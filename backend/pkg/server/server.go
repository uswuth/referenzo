package server

import (
	"context"

	internalapp "referenzo/backend/internal/app"
	internalconfig "referenzo/backend/internal/platform/config"
)

type Config = internalconfig.Config

type Server struct {
	app *internalapp.Application
}

func LoadConfig() Config {
	return internalconfig.Load()
}

func New(cfg Config) (*Server, error) {
	application, err := internalapp.New(cfg)
	if err != nil {
		return nil, err
	}
	return &Server{app: application}, nil
}

func (s *Server) Config() Config {
	return s.app.Config
}

func (s *Server) Start() error {
	return s.app.Start()
}

func (s *Server) Shutdown(ctx context.Context) error {
	return s.app.Shutdown(ctx)
}

func (s *Server) LogError(msg string, err error) {
	s.app.Logger.Error(msg, "error", err)
}

func (s *Server) RunSeeds(ctx context.Context) error {
	_, err := s.app.RunSeeds(ctx)
	return err
}
