package auth

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"sync"
	"time"
)

var (
	// ErrDuplicateCallback indicates a second callback hit the listener after
	// the single permitted callback was already received.
	ErrDuplicateCallback = errors.New("duplicate oauth callback ignored")
	// ErrCallbackClosed indicates the listener was shut down before a callback arrived.
	ErrCallbackClosed = errors.New("oauth callback listener closed")
)

// CallbackResult contains raw values extracted from the single accepted
// loopback callback request. Callers must never log Code or State.
type CallbackResult struct {
	Code             string
	State            string
	Error            string
	ErrorDescription string
}

// LoopbackListener listens on 127.0.0.1 with an OS-assigned ephemeral port for
// a single GET /oauth/callback request (RFC 8252 §7.3).
type LoopbackListener struct {
	listener    net.Listener
	server      *http.Server
	redirectURI string
	host        string
	resultCh    chan CallbackResult
	once        sync.Once
	closeOnce   sync.Once
}

func StartLoopbackListener() (*LoopbackListener, error) {
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return nil, fmt.Errorf("listen loopback callback: %w", err)
	}
	tcpAddr, ok := ln.Addr().(*net.TCPAddr)
	if !ok || tcpAddr.Port < 1 || tcpAddr.Port > 65535 {
		_ = ln.Close()
		return nil, errors.New("unexpected loopback listener address")
	}

	host := "127.0.0.1:" + strconv.Itoa(tcpAddr.Port)
	ll := &LoopbackListener{
		listener:    ln,
		redirectURI: "http://" + host + CallbackPath,
		host:        host,
		resultCh:    make(chan CallbackResult, 1),
	}

	ll.server = &http.Server{
		Handler:           http.HandlerFunc(ll.handleCallback),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       5 * time.Second,
		WriteTimeout:      5 * time.Second,
		IdleTimeout:       5 * time.Second,
	}

	go func() {
		_ = ll.server.Serve(ln)
	}()

	return ll, nil
}

func (l *LoopbackListener) RedirectURI() string {
	return l.redirectURI
}

// Wait blocks until one valid callback request arrives, ctx expires/cancels,
// or Close is called. The listener is always shut down before Wait returns.
func (l *LoopbackListener) Wait(ctx context.Context) (CallbackResult, error) {
	defer l.Close()

	select {
	case res := <-l.resultCh:
		return res, nil
	case <-ctx.Done():
		return CallbackResult{}, ctx.Err()
	}
}

func (l *LoopbackListener) Close() {
	l.closeOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = l.server.Shutdown(ctx)
		_ = l.listener.Close()
	})
}

func (l *LoopbackListener) handleCallback(w http.ResponseWriter, r *http.Request) {
	setCallbackHeaders(w)

	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if r.URL.Path != CallbackPath {
		http.NotFound(w, r)
		return
	}
	if r.Host != l.host {
		http.Error(w, "Invalid host header", http.StatusBadRequest)
		return
	}

	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		http.Error(w, "Malformed callback query", http.StatusBadRequest)
		return
	}
	res := CallbackResult{
		Code:             q.Get("code"),
		State:            q.Get("state"),
		Error:            q.Get("error"),
		ErrorDescription: q.Get("error_description"),
	}
	if res.State == "" || (res.Code == "" && res.Error == "") || (res.Code != "" && res.Error != "") {
		http.Error(w, "Invalid authorization callback", http.StatusBadRequest)
		return
	}

	accepted := false
	l.once.Do(func() {
		accepted = true
		l.resultCh <- res
	})
	if !accepted {
		http.Error(w, "Authorization response already received", http.StatusConflict)
		return
	}

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	if res.Error != "" {
		_, _ = w.Write([]byte(callbackHTML("Authorization cancelled", "You can close this browser tab and return to Referenzo.")))
		return
	}
	_, _ = w.Write([]byte(callbackHTML("Authorization received", "You can close this browser tab and return to Referenzo.")))
}

func setCallbackHeaders(w http.ResponseWriter) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("Pragma", "no-cache")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
}

func callbackHTML(title, message string) string {
	return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"referrer\" content=\"no-referrer\"><title>" +
		title +
		"</title></head><body style=\"font-family:system-ui,sans-serif;max-width:420px;margin:18vh auto;padding:24px;text-align:center\"><h1>" +
		title +
		"</h1><p>" +
		message +
		"</p></body></html>"
}
