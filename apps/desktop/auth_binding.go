package main

import "referenzo/desktop/internal/auth"

// DesktopAuthBinding exposes only non-secret authentication lifecycle methods
// to the Wails v3 WebView / React frontend. Raw tokens and SessionManager stay
// strictly inside the Go runtime.
type DesktopAuthBinding struct {
	service *auth.DesktopAuthService
}

func NewDesktopAuthBinding(service *auth.DesktopAuthService) *DesktopAuthBinding {
	return &DesktopAuthBinding{service: service}
}

func (b *DesktopAuthBinding) GetStatus() auth.AuthStatus {
	return b.service.GetStatus()
}

func (b *DesktopAuthBinding) RestoreSession() auth.AuthStatus {
	return b.service.RestoreSession()
}

func (b *DesktopAuthBinding) StartLogin() auth.AuthStatus {
	return b.service.StartLogin()
}

func (b *DesktopAuthBinding) CancelLogin() {
	b.service.CancelLogin()
}

func (b *DesktopAuthBinding) RefreshSession() auth.AuthStatus {
	return b.service.RefreshSession()
}

func (b *DesktopAuthBinding) Logout() auth.AuthStatus {
	return b.service.Logout()
}
