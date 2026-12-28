//go:build windows

package auth

import (
	"encoding/json"
	"errors"
	"fmt"
	"runtime"
	"syscall"
	"unsafe"
)

const (
	credTypeGeneric          = 1
	credPersistLocalMachine  = 2 // CRED_PERSIST_LOCAL_MACHINE
	errorNotFound            = 1168
	maxCredentialBlobBytes   = 512 * 5
)

var (
	advapi32    = syscall.NewLazyDLL("advapi32.dll")
	procWriteW  = advapi32.NewProc("CredWriteW")
	procReadW   = advapi32.NewProc("CredReadW")
	procDeleteW = advapi32.NewProc("CredDeleteW")
	procFree    = advapi32.NewProc("CredFree")
)

type winCredential struct {
	Flags              uint32
	Type               uint32
	TargetName         *uint16
	Comment            *uint16
	LastWritten        syscall.Filetime
	CredentialBlobSize uint32
	CredentialBlob     *byte
	Persist            uint32
	AttributeCount     uint32
	Attributes         uintptr
	TargetAlias        *uint16
	UserName           *uint16
}

// OSCredentialStore stores desktop refresh credentials in Windows Credential Manager.
type OSCredentialStore struct {
	target string
}

func NewOSCredentialStore(target string) CredentialStore {
	if target == "" {
		target = DefaultCredentialTarget
	}
	return &OSCredentialStore{target: target}
}

func (s *OSCredentialStore) Save(creds StoredCredentials) error {
	blob, err := json.Marshal(creds)
	if err != nil {
		return fmt.Errorf("marshal credentials: %w", err)
	}
	if len(blob) > maxCredentialBlobBytes {
		return errors.New("credential payload exceeds Windows Credential Manager limit")
	}
	targetUTF16, err := syscall.UTF16PtrFromString(s.target)
	if err != nil {
		return fmt.Errorf("encode target name: %w", err)
	}
	userUTF16, err := syscall.UTF16PtrFromString(creds.UserID)
	if err != nil {
		return fmt.Errorf("encode user name: %w", err)
	}

	cred := winCredential{
		Type:               credTypeGeneric,
		TargetName:         targetUTF16,
		CredentialBlobSize: uint32(len(blob)),
		CredentialBlob:     &blob[0],
		Persist:            credPersistLocalMachine,
		UserName:           userUTF16,
	}

	r1, _, callErr := procWriteW.Call(uintptr(unsafe.Pointer(&cred)), 0)
	runtime.KeepAlive(blob)
	runtime.KeepAlive(targetUTF16)
	runtime.KeepAlive(userUTF16)
	clear(blob)
	if r1 == 0 {
		return fmt.Errorf("windows CredWriteW failed: %w", callErr)
	}
	return nil
}

func (s *OSCredentialStore) Load() (StoredCredentials, error) {
	targetUTF16, err := syscall.UTF16PtrFromString(s.target)
	if err != nil {
		return StoredCredentials{}, fmt.Errorf("encode target name: %w", err)
	}

	var credPtr *winCredential
	r1, _, callErr := procReadW.Call(
		uintptr(unsafe.Pointer(targetUTF16)),
		credTypeGeneric,
		0,
		uintptr(unsafe.Pointer(&credPtr)),
	)
	runtime.KeepAlive(targetUTF16)
	if r1 == 0 {
		if errno, ok := callErr.(syscall.Errno); ok && errno == errorNotFound {
			return StoredCredentials{}, ErrCredentialsNotFound
		}
		return StoredCredentials{}, fmt.Errorf("windows CredReadW failed: %w", callErr)
	}
	defer procFree.Call(uintptr(unsafe.Pointer(credPtr)))

	if credPtr == nil || credPtr.CredentialBlob == nil || credPtr.CredentialBlobSize == 0 {
		return StoredCredentials{}, ErrCredentialsNotFound
	}
	blob := unsafe.Slice(credPtr.CredentialBlob, credPtr.CredentialBlobSize)
	var creds StoredCredentials
	if err := json.Unmarshal(blob, &creds); err != nil {
		return StoredCredentials{}, fmt.Errorf("decode stored credentials: %w", err)
	}
	if creds.RefreshToken == "" {
		return StoredCredentials{}, ErrCredentialsNotFound
	}
	return creds, nil
}

func (s *OSCredentialStore) Delete() error {
	targetUTF16, err := syscall.UTF16PtrFromString(s.target)
	if err != nil {
		return fmt.Errorf("encode target name: %w", err)
	}

	r1, _, callErr := procDeleteW.Call(
		uintptr(unsafe.Pointer(targetUTF16)),
		credTypeGeneric,
		0,
	)
	runtime.KeepAlive(targetUTF16)
	if r1 == 0 {
		if errno, ok := callErr.(syscall.Errno); ok && errno == errorNotFound {
			return nil
		}
		return fmt.Errorf("windows CredDeleteW failed: %w", callErr)
	}
	return nil
}
