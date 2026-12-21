package middleware

import (
	"math"
	"strconv"
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

type rateBucket struct {
	count   int
	resetAt time.Time
}

const maxRateLimitBuckets = 4096

func RateLimit(maxRequests int, window time.Duration) fiber.Handler {
	if maxRequests <= 0 {
		maxRequests = 30
	}
	if window <= 0 {
		window = time.Minute
	}

	var mu sync.Mutex
	buckets := make(map[string]*rateBucket)

	return func(c fiber.Ctx) error {
		key := c.IP() + ":" + c.Path()
		now := time.Now().UTC()

		mu.Lock()
		if len(buckets) > maxRateLimitBuckets/2 {
			for k, b := range buckets {
				if now.After(b.resetAt) {
					delete(buckets, k)
				}
			}
			// Hard cap if still above threshold to guarantee bounded memory.
			if len(buckets) > maxRateLimitBuckets {
				for k := range buckets {
					delete(buckets, k)
					if len(buckets) <= maxRateLimitBuckets/2 {
						break
					}
				}
			}
		}

		bucket, exists := buckets[key]
		if !exists || now.After(bucket.resetAt) {
			buckets[key] = &rateBucket{count: 1, resetAt: now.Add(window)}
			mu.Unlock()
			return c.Next()
		}

		bucket.count++
		exceeded := bucket.count > maxRequests
		retryAfter := int(math.Ceil(bucket.resetAt.Sub(now).Seconds()))
		if retryAfter < 1 {
			retryAfter = 1
		}
		mu.Unlock()

		if exceeded {
			c.Set("Retry-After", strconv.Itoa(retryAfter))
			return shared.NewTooManyRequestsError("Too many requests; please try again later")
		}
		return c.Next()
	}
}
