package desktopauth

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrTxNotFound      = errors.New("desktop auth transaction not found")
	ErrTxExpired       = errors.New("desktop auth transaction expired")
	ErrTxInvalidStatus = errors.New("desktop auth transaction is not in a valid state for this operation")
	ErrTxDenied        = errors.New("desktop auth transaction was denied")
	ErrCodeNotFound    = errors.New("authorization code not found")
	ErrCodeAlreadyUsed = errors.New("authorization code already consumed")
)

type TransitionResult struct {
	RedirectURI string
	State       string
}

type DesktopAuthRepositoryInterface interface {
	Create(ctx context.Context, record *DesktopAuthTransaction) error
	FindByID(ctx context.Context, id uuid.UUID) (*DesktopAuthTransaction, error)
	FindByCodeHash(ctx context.Context, codeHash string) (*DesktopAuthTransaction, error)
	ApproveTx(ctx context.Context, id, userID uuid.UUID, codeHash string, now, codeExpiresAt time.Time) (*TransitionResult, error)
	DenyTx(ctx context.Context, id uuid.UUID, now time.Time) (*TransitionResult, error)
	ExpireIfDue(ctx context.Context, id uuid.UUID, now time.Time) error
	ExchangeTx(ctx context.Context, codeHash string, now time.Time, fn func(tx *gorm.DB, record *DesktopAuthTransaction) error) error
	DeleteExpiredBefore(ctx context.Context, cutoff time.Time) (int64, error)
}

type DesktopAuthRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *DesktopAuthRepository) Create(ctx context.Context, record *DesktopAuthTransaction) error {
	return r.DB.WithContext(ctx).Create(record).Error
}

func (r *DesktopAuthRepository) FindByID(ctx context.Context, id uuid.UUID) (*DesktopAuthTransaction, error) {
	var record DesktopAuthTransaction
	if err := r.DB.WithContext(ctx).Take(&record, "id = ?", id.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTxNotFound
		}
		return nil, err
	}
	return &record, nil
}

func (r *DesktopAuthRepository) FindByCodeHash(ctx context.Context, codeHash string) (*DesktopAuthTransaction, error) {
	var record DesktopAuthTransaction
	if err := r.DB.WithContext(ctx).Take(&record, "code_hash = ?", codeHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCodeNotFound
		}
		return nil, err
	}
	return &record, nil
}

// ApproveTx atomically transitions a pending, unexpired transaction to approved,
// stores code_hash, shortens expires_at to the authorization-code TTL, clears
// state to NULL, and returns the original state + redirect_uri for the single
// loopback callback redirect.
func (r *DesktopAuthRepository) ApproveTx(ctx context.Context, id, userID uuid.UUID, codeHash string, now, codeExpiresAt time.Time) (*TransitionResult, error) {
	var out *TransitionResult
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var current DesktopAuthTransaction
		if err := tx.Take(&current, "id = ?", id.String()).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrTxNotFound
			}
			return err
		}
		if current.Status != StatusPending {
			return ErrTxInvalidStatus
		}
		if !current.ExpiresAt.After(now) {
			if err := clearExpiredTx(tx, id, now); err != nil {
				return err
			}
			return ErrTxExpired
		}

		res := tx.Model(&DesktopAuthTransaction{}).
			Where("id = ? AND status = ? AND expires_at > ?", id.String(), StatusPending, now).
			Updates(map[string]any{
				"status":              StatusApproved,
				"approved_by_user_id": userID.String(),
				"code_hash":           codeHash,
				"approved_at":         now,
				"expires_at":          codeExpiresAt,
				"state":               nil,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected != 1 {
			return classifyPendingTransitionFailure(tx, id, now)
		}

		stateVal := ""
		if current.State != nil {
			stateVal = *current.State
		}
		out = &TransitionResult{
			RedirectURI: current.RedirectURI,
			State:       stateVal,
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}

// DenyTx atomically transitions a pending, unexpired transaction to denied,
// clears state to NULL, and returns the original state + redirect_uri.
func (r *DesktopAuthRepository) DenyTx(ctx context.Context, id uuid.UUID, now time.Time) (*TransitionResult, error) {
	var out *TransitionResult
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var current DesktopAuthTransaction
		if err := tx.Take(&current, "id = ?", id.String()).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrTxNotFound
			}
			return err
		}
		if current.Status != StatusPending {
			return ErrTxInvalidStatus
		}
		if !current.ExpiresAt.After(now) {
			if err := clearExpiredTx(tx, id, now); err != nil {
				return err
			}
			return ErrTxExpired
		}

		res := tx.Model(&DesktopAuthTransaction{}).
			Where("id = ? AND status = ? AND expires_at > ?", id.String(), StatusPending, now).
			Updates(map[string]any{
				"status": StatusDenied,
				"state":  nil,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected != 1 {
			return classifyPendingTransitionFailure(tx, id, now)
		}

		stateVal := ""
		if current.State != nil {
			stateVal = *current.State
		}
		out = &TransitionResult{
			RedirectURI: current.RedirectURI,
			State:       stateVal,
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (r *DesktopAuthRepository) ExpireIfDue(ctx context.Context, id uuid.UUID, now time.Time) error {
	return clearExpiredTx(r.DB.WithContext(ctx), id, now)
}

// ExchangeTx atomically looks up the transaction by code_hash and claims it
// approved -> consumed. Unknown codes return ErrCodeNotFound without modifying
// any active transaction.
//
// Inside fn(tx, record), returning nil commits the consumed state (e.g. to burn
// a valid code that failed PKCE/client_id/redirect_uri verification or to commit
// session creation + audit event atomically). Returning a non-nil error rolls
// back the entire transaction.
func (r *DesktopAuthRepository) ExchangeTx(ctx context.Context, codeHash string, now time.Time, fn func(tx *gorm.DB, record *DesktopAuthTransaction) error) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var record DesktopAuthTransaction
		if err := tx.Take(&record, "code_hash = ?", codeHash).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrCodeNotFound
			}
			return err
		}

		claimRes := tx.Model(&DesktopAuthTransaction{}).
			Where("id = ? AND status = ? AND expires_at > ?", record.ID.String(), StatusApproved, now).
			Updates(map[string]any{
				"status":      StatusConsumed,
				"consumed_at": now,
				"state":       nil,
			})
		if claimRes.Error != nil {
			return claimRes.Error
		}
		if claimRes.RowsAffected != 1 {
			return classifyExchangeClaimFailure(tx, record.ID, now)
		}

		return fn(tx, &record)
	})
}

func (r *DesktopAuthRepository) DeleteExpiredBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	res := r.DB.WithContext(ctx).
		Where("expires_at < ?", cutoff).
		Delete(&DesktopAuthTransaction{})
	return res.RowsAffected, res.Error
}

func clearExpiredTx(tx *gorm.DB, id uuid.UUID, now time.Time) error {
	return tx.Model(&DesktopAuthTransaction{}).
		Where("id = ? AND status IN ? AND expires_at <= ?", id.String(), []string{StatusPending, StatusApproved}, now).
		Updates(map[string]any{
			"status": StatusExpired,
			"state":  nil,
		}).Error
}

func classifyPendingTransitionFailure(tx *gorm.DB, id uuid.UUID, now time.Time) error {
	var current DesktopAuthTransaction
	if err := tx.Select("status", "expires_at").Take(&current, "id = ?", id.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrTxNotFound
		}
		return err
	}
	if !current.ExpiresAt.After(now) {
		return ErrTxExpired
	}
	return ErrTxInvalidStatus
}

func classifyExchangeClaimFailure(tx *gorm.DB, id uuid.UUID, now time.Time) error {
	var current DesktopAuthTransaction
	if err := tx.Select("status", "expires_at").Take(&current, "id = ?", id.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrCodeNotFound
		}
		return err
	}
	switch current.Status {
	case StatusConsumed:
		return ErrCodeAlreadyUsed
	case StatusDenied:
		return ErrTxDenied
	case StatusExpired:
		return ErrTxExpired
	default:
		if !current.ExpiresAt.After(now) {
			return ErrTxExpired
		}
		return ErrTxInvalidStatus
	}
}
