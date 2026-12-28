package main

import "runtime"

type AppInfo struct {
	Name       string `json:"name"`
	Version    string `json:"version"`
	APIBaseURL string `json:"apiBaseUrl"`
	Platform   string `json:"platform"`
	GoVersion  string `json:"goVersion"`
}

type AppService struct {
	name       string
	version    string
	apiBaseURL string
}

func NewAppService(name, version, apiBaseURL string) *AppService {
	return &AppService{
		name:       name,
		version:    version,
		apiBaseURL: apiBaseURL,
	}
}

func (s *AppService) GetAppInfo() AppInfo {
	return AppInfo{
		Name:       s.name,
		Version:    s.version,
		APIBaseURL: s.apiBaseURL,
		Platform:   runtime.GOOS + "/" + runtime.GOARCH,
		GoVersion:  runtime.Version(),
	}
}
