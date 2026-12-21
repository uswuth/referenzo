package main

import (
	"runtime"

	"referenzo/backend/pkg/server"
)

type AppInfo struct {
	Name       string `json:"name"`
	Version    string `json:"version"`
	APIBaseURL string `json:"apiBaseUrl"`
	Platform   string `json:"platform"`
	GoVersion  string `json:"goVersion"`
}

type AppService struct {
	cfg server.Config
}

func NewAppService(cfg server.Config) *AppService {
	return &AppService{cfg: cfg}
}

func (s *AppService) GetAppInfo() AppInfo {
	return AppInfo{
		Name:       s.cfg.AppName,
		Version:    s.cfg.AppVersion,
		APIBaseURL: "http://" + s.cfg.Address() + "/api/v1",
		Platform:   runtime.GOOS + "/" + runtime.GOARCH,
		GoVersion:  runtime.Version(),
	}
}
