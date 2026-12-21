package mailer

import (
	"context"
	"fmt"
	"log/slog"
	"net/smtp"
	"strings"
	"sync"
)

type Message struct {
	To      string
	Subject string
	Body    string
	Kind    string
	Token   string
}

type Mailer interface {
	SendVerificationEmail(ctx context.Context, to, token string) error
	SendPasswordResetEmail(ctx context.Context, to, token string) error
	SendWorkspaceInvitation(ctx context.Context, to, workspaceName, token string) error
}

type SMTPConfig struct {
	Host     string
	Port     string
	Username string
	Password string
	From     string
}

type SMTPMailer struct {
	cfg SMTPConfig
}

func NewSMTPMailer(cfg SMTPConfig) *SMTPMailer {
	return &SMTPMailer{cfg: cfg}
}

func (m *SMTPMailer) SendVerificationEmail(ctx context.Context, to, token string) error {
	body := fmt.Sprintf("Verify your Referenzo email address using this token:\n\n%s\n\nThis token expires in 24 hours.", token)
	return m.send(ctx, to, "Verify your Referenzo email", body)
}

func (m *SMTPMailer) SendPasswordResetEmail(ctx context.Context, to, token string) error {
	body := fmt.Sprintf("Reset your Referenzo password using this token:\n\n%s\n\nThis token expires in 1 hour.", token)
	return m.send(ctx, to, "Reset your Referenzo password", body)
}

func (m *SMTPMailer) SendWorkspaceInvitation(ctx context.Context, to, workspaceName, token string) error {
	body := fmt.Sprintf("You have been invited to join the Referenzo workspace %q.\n\nAccept token:\n%s\n\nThis invitation expires in 72 hours.", workspaceName, token)
	return m.send(ctx, to, fmt.Sprintf("Invitation to %s on Referenzo", workspaceName), body)
}

func (m *SMTPMailer) send(ctx context.Context, to, subject, body string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	addr := m.cfg.Host + ":" + m.cfg.Port
	var auth smtp.Auth
	if m.cfg.Username != "" {
		auth = smtp.PlainAuth("", m.cfg.Username, m.cfg.Password, m.cfg.Host)
	}
	msg := strings.Join([]string{
		"From: " + m.cfg.From,
		"To: " + to,
		"Subject: " + subject,
		"MIME-Version: 1.0",
		"Content-Type: text/plain; charset=UTF-8",
		"",
		body,
	}, "\r\n")
	return smtp.SendMail(addr, auth, m.cfg.From, []string{to}, []byte(msg))
}

// MemoryMailer captures outbound messages in memory for test and local development environments
// without ever returning token material in HTTP responses.
type MemoryMailer struct {
	mu       sync.Mutex
	messages []Message
	log      *slog.Logger
	isTest   bool
}

func NewMemoryMailer(log *slog.Logger, isTest bool) *MemoryMailer {
	return &MemoryMailer{
		log:    log,
		isTest: isTest,
	}
}

func (m *MemoryMailer) SendVerificationEmail(_ context.Context, to, token string) error {
	m.record(Message{
		To:      strings.ToLower(strings.TrimSpace(to)),
		Subject: "Verify your Referenzo email",
		Kind:    "verification",
		Token:   token,
	})
	return nil
}

func (m *MemoryMailer) SendPasswordResetEmail(_ context.Context, to, token string) error {
	m.record(Message{
		To:      strings.ToLower(strings.TrimSpace(to)),
		Subject: "Reset your Referenzo password",
		Kind:    "password_reset",
		Token:   token,
	})
	return nil
}

func (m *MemoryMailer) SendWorkspaceInvitation(_ context.Context, to, workspaceName, token string) error {
	m.record(Message{
		To:      strings.ToLower(strings.TrimSpace(to)),
		Subject: fmt.Sprintf("Invitation to %s", workspaceName),
		Kind:    "workspace_invitation",
		Token:   token,
	})
	return nil
}

func (m *MemoryMailer) record(msg Message) {
	m.mu.Lock()
	m.messages = append(m.messages, msg)
	m.mu.Unlock()
	if m.log != nil && !m.isTest {
		m.log.Info("dev mailer captured message (not sent over SMTP)", "kind", msg.Kind, "to", msg.To)
	}
}

func (m *MemoryMailer) LastToken(to, kind string) string {
	target := strings.ToLower(strings.TrimSpace(to))
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := len(m.messages) - 1; i >= 0; i-- {
		if m.messages[i].To == target && (kind == "" || m.messages[i].Kind == kind) {
			return m.messages[i].Token
		}
	}
	return ""
}
