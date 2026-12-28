package desktopauth

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/shared"
)

type DesktopAuthServiceInterface interface {
	Authorize(ctx context.Context, req AuthorizeRequest) (*AuthorizeResponse, error)
	GetTransaction(ctx context.Context, id uuid.UUID) (*TransactionMetadataDTO, error)
	Approve(ctx context.Context, id, userID uuid.UUID, ip, userAgent string) (*CallbackResponse, error)
	Deny(ctx context.Context, id, userID uuid.UUID, ip, userAgent string) (*CallbackResponse, error)
	Exchange(ctx context.Context, req ExchangeRequest, ip, userAgent string) (*DesktopTokenResponse, error)
	Refresh(ctx context.Context, req DesktopRefreshRequest, ip, userAgent string) (*DesktopTokenResponse, error)
}

type DesktopAuthService struct {
	Repository        DesktopAuthRepositoryInterface      `di.inject:"desktopauth.repository"`
	SessionRepository sessions.SessionRepositoryInterface `di.inject:"sessions.repository"`
	SessionService    sessions.SessionServiceInterface    `di.inject:"sessions.service"`
}

func (s *DesktopAuthService) Authorize(ctx context.Context, req AuthorizeRequest) (*AuthorizeResponse, error) {
	if err := validateClientID(req.ClientID); err != nil {
		return nil, shared.NewBadRequestError(err.Error())
	}
	if err := validateLoopbackRedirectURI(req.RedirectURI); err != nil {
		return nil, shared.NewBadRequestError(err.Error())
	}
	if err := validatePKCEChallenge(req.CodeChallengeMethod, req.CodeChallenge); err != nil {
		return nil, shared.NewBadRequestError(err.Error())
	}
	if err := validateState(req.State); err != nil {
		return nil, shared.NewBadRequestError(err.Error())
	}

	now := time.Now().UTC()
	stateCopy := req.State
	record := &DesktopAuthTransaction{
		// Intentionally kept as UUIDv4 (opaque external identifier): transaction_id
		// is exposed in browser URLs (?transaction_id=...) and used by Approve/Deny
		// to address pending transactions; avoiding UUIDv7 removes creation-timestamp
		// leakage and reduces enumeration correlation. Authorization still relies on
		// authenticated userID, atomic status transition, 256-bit code_hash, and PKCE.
		ID:                  uuid.New(),
		ClientID:            req.ClientID,
		RedirectURI:         req.RedirectURI,
		CodeChallenge:       req.CodeChallenge,
		CodeChallengeMethod: req.CodeChallengeMethod,
		State:               &stateCopy,
		Status:              StatusPending,
		ExpiresAt:           now.Add(PendingTransactionTTL),
		CreatedAt:           now,
	}

	if err := s.Repository.Create(ctx, record); err != nil {
		return nil, shared.NewInternalError(err)
	}

	return &AuthorizeResponse{
		TransactionID: record.ID.String(),
		ExpiresAt:     record.ExpiresAt,
	}, nil
}

func (s *DesktopAuthService) GetTransaction(ctx context.Context, id uuid.UUID) (*TransactionMetadataDTO, error) {
	record, err := s.Repository.FindByID(ctx, id)
	if err != nil {
		if errors.Is(err, ErrTxNotFound) {
			return nil, shared.NewNotFoundError("Authorization transaction not found")
		}
		return nil, shared.NewInternalError(err)
	}

	now := time.Now().UTC()
	status := record.Status
	if (status == StatusPending || status == StatusApproved) && !record.ExpiresAt.After(now) {
		_ = s.Repository.ExpireIfDue(ctx, id, now)
		status = StatusExpired
	}

	return &TransactionMetadataDTO{
		TransactionID: record.ID.String(),
		ClientID:      record.ClientID,
		Status:        status,
		ExpiresAt:     record.ExpiresAt,
	}, nil
}

func (s *DesktopAuthService) Approve(ctx context.Context, id, userID uuid.UUID, ip, userAgent string) (*CallbackResponse, error) {
	rawCode, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	codeHash := shared.HashToken(rawCode)
	now := time.Now().UTC()
	codeExpiresAt := now.Add(AuthCodeTTL)

	res, err := s.Repository.ApproveTx(ctx, id, userID, codeHash, now, codeExpiresAt)
	if err != nil {
		return nil, mapTransitionError(err)
	}

	s.SessionService.Audit(ctx, userID.String(), "", "desktop_auth_approved", "success", ip, userAgent, "")

	params := url.Values{}
	params.Set("code", rawCode)
	params.Set("state", res.State)
	return &CallbackResponse{
		RedirectURL: buildCallbackURL(res.RedirectURI, params),
	}, nil
}

func (s *DesktopAuthService) Deny(ctx context.Context, id, userID uuid.UUID, ip, userAgent string) (*CallbackResponse, error) {
	now := time.Now().UTC()
	res, err := s.Repository.DenyTx(ctx, id, now)
	if err != nil {
		return nil, mapTransitionError(err)
	}

	s.SessionService.Audit(ctx, userID.String(), "", "desktop_auth_denied", "success", ip, userAgent, "")

	params := url.Values{}
	params.Set("error", "access_denied")
	params.Set("state", res.State)
	return &CallbackResponse{
		RedirectURL: buildCallbackURL(res.RedirectURI, params),
	}, nil
}

func (s *DesktopAuthService) Exchange(ctx context.Context, req ExchangeRequest, ip, userAgent string) (*DesktopTokenResponse, error) {
	if strings.TrimSpace(req.Code) == "" || strings.TrimSpace(req.CodeVerifier) == "" {
		return nil, shared.NewBadRequestError("code and code_verifier are required")
	}

	codeHash := shared.HashToken(req.Code)
	now := time.Now().UTC()

	// Fast non-mutating lookup to obtain the approving user and pre-sign the JWT
	// outside the write transaction (prevents SQLite MaxOpenConns=1 deadlocks and
	// guarantees zero DB writes if signing fails).
	lookup, err := s.Repository.FindByCodeHash(ctx, codeHash)
	if err != nil {
		return nil, mapExchangeError(err)
	}
	if lookup.Status == StatusConsumed {
		return nil, mapExchangeError(ErrCodeAlreadyUsed)
	}
	if lookup.Status == StatusDenied {
		return nil, mapExchangeError(ErrTxDenied)
	}
	if lookup.Status != StatusApproved || !lookup.ExpiresAt.After(now) {
		return nil, mapExchangeError(ErrTxExpired)
	}
	if lookup.ApprovedByUserID == nil {
		return nil, shared.NewUnauthorizedError("Invalid authorization grant")
	}

	var preCheck *sessions.PreparedSession
	var failureReason error

	bindingValid := lookup.ClientID == req.ClientID &&
		lookup.RedirectURI == req.RedirectURI &&
		verifyPKCEChallenge(req.CodeVerifier, lookup.CodeChallenge)

	if bindingValid {
		preCheck, err = s.SessionService.PrepareSession(ctx, *lookup.ApprovedByUserID, sessions.ClientTypeDesktop, lookup.ClientID, ip, userAgent)
		if err != nil {
			return nil, err
		}
	}

	err = s.Repository.ExchangeTx(ctx, codeHash, now, func(tx *gorm.DB, claimed *DesktopAuthTransaction) error {
		if claimed.ClientID != req.ClientID || claimed.RedirectURI != req.RedirectURI || !verifyPKCEChallenge(req.CodeVerifier, claimed.CodeChallenge) {
			failureReason = shared.NewUnauthorizedError("Invalid authorization grant")
			evt := buildAuditEvent(claimed.ApprovedByUserID, uuid.Nil, "desktop_auth_exchange_failed", "failure", ip, userAgent, "Binding or PKCE verification failed", now)
			// Return nil so the consumed state commits (burns the valid code).
			return tx.Create(evt).Error
		}
		if preCheck == nil || claimed.ApprovedByUserID == nil || *claimed.ApprovedByUserID != preCheck.Session.UserID {
			failureReason = shared.NewUnauthorizedError("Invalid authorization grant")
			return failureReason
		}

		if err := s.SessionRepository.CreateSessionTx(tx, preCheck.Session, preCheck.Refresh, preCheck.Device); err != nil {
			return err
		}
		evt := buildAuditEvent(&preCheck.Session.UserID, preCheck.Session.ID, "desktop_auth_exchange", "success", ip, userAgent, "", now)
		return tx.Create(evt).Error
	})
	if err != nil {
		return nil, mapExchangeError(err)
	}
	if failureReason != nil {
		return nil, failureReason
	}

	return toDesktopTokenResponse(preCheck.Issued), nil
}

func (s *DesktopAuthService) Refresh(ctx context.Context, req DesktopRefreshRequest, ip, userAgent string) (*DesktopTokenResponse, error) {
	issued, err := s.SessionService.RotateForClient(ctx, req.RefreshToken, sessions.ClientTypeDesktop, ip, userAgent)
	if err != nil {
		return nil, err
	}
	return toDesktopTokenResponse(issued), nil
}

func buildAuditEvent(userID *uuid.UUID, sessionID uuid.UUID, eventType, outcome, ip, userAgent, detail string, now time.Time) *sessions.AuthenticationEvent {
	uidStr := ""
	if userID != nil {
		uidStr = userID.String()
	}
	sidStr := ""
	if sessionID != uuid.Nil {
		sidStr = sessionID.String()
	}
	if len(userAgent) > 255 {
		userAgent = userAgent[:255]
	}
	if len(ip) > 64 {
		ip = ip[:64]
	}
	return &sessions.AuthenticationEvent{
		ID:        shared.NewID(),
		UserID:    uidStr,
		SessionID: sidStr,
		EventType: eventType,
		Outcome:   outcome,
		IPAddress: ip,
		UserAgent: userAgent,
		Detail:    detail,
		CreatedAt: now,
	}
}

func toDesktopTokenResponse(issued *sessions.IssuedSession) *DesktopTokenResponse {
	return &DesktopTokenResponse{
		AccessToken:      issued.AccessToken,
		AccessExpiresAt:  issued.AccessExpiry,
		RefreshToken:     issued.RawRefresh,
		RefreshExpiresAt: issued.RefreshExpiry,
		SessionID:        issued.Session.ID.String(),
		UserID:           issued.Session.UserID.String(),
		ClientType:       issued.Session.ClientType,
	}
}

func mapTransitionError(err error) error {
	switch {
	case errors.Is(err, ErrTxNotFound):
		return shared.NewNotFoundError("Authorization transaction not found")
	case errors.Is(err, ErrTxExpired):
		return shared.NewBadRequestError("Authorization transaction has expired")
	case errors.Is(err, ErrTxInvalidStatus):
		return shared.NewConflictError("Authorization transaction is no longer pending")
	default:
		return shared.NewInternalError(err)
	}
}

func mapExchangeError(err error) error {
	switch {
	case errors.Is(err, ErrCodeNotFound),
		errors.Is(err, ErrCodeAlreadyUsed),
		errors.Is(err, ErrTxExpired),
		errors.Is(err, ErrTxDenied),
		errors.Is(err, ErrTxInvalidStatus):
		return shared.NewUnauthorizedError("Invalid authorization grant")
	default:
		return shared.NewInternalError(err)
	}
}
