package health

import (
	"context"
	"time"

	"gorm.io/gorm"

	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
)

type HealthServiceInterface interface {
	Check(ctx context.Context) HealthResponse
}

type HealthService struct {
	DB     *gorm.DB       `di.inject:"platform.database"`
	Config *config.Config `di.inject:"platform.config"`
}

func (s *HealthService) Check(ctx context.Context) HealthResponse {
	dbStatus := "connected"
	overallStatus := "ok"

	pingCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	if err := database.Ping(pingCtx, s.DB); err != nil {
		dbStatus = "disconnected"
		overallStatus = "degraded"
	}

	return HealthResponse{
		Status:    overallStatus,
		AppName:   s.Config.AppName,
		Version:   s.Config.AppVersion,
		Database:  dbStatus,
		Timestamp: time.Now().UTC(),
	}
}
