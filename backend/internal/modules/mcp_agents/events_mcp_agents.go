package mcpagents

import (
	"sync"
)

// EventPublisher decouples MCP protocol instrumentation from real-time delivery
// (e.g., future Observatory SSE or WebSocket streams).
type EventPublisher interface {
	Publish(event AgentEvent)
	Subscribe() (<-chan AgentEvent, func())
}

// InMemoryEventBus is a thread-safe, non-blocking fan-out pub/sub bus.
// Slow subscribers drop events rather than stalling MCP protocol handlers.
//
// Multi-instance deployment note (AUD-018): this bus is process-local. When
// running multiple backend instances behind a load balancer, swap in an
// EventPublisher backed by PostgreSQL LISTEN/NOTIFY or Redis Pub/Sub so SSE
// subscribers on every instance receive published events.
type InMemoryEventBus struct {
	mu          sync.RWMutex
	subscribers map[uint64]chan AgentEvent
	nextID      uint64
}

const subscriberBufferSize = 64

func (b *InMemoryEventBus) Publish(event AgentEvent) {
	b.mu.RLock()
	defer b.mu.RUnlock()
	for _, ch := range b.subscribers {
		select {
		case ch <- event:
		default:
		}
	}
}

func (b *InMemoryEventBus) Subscribe() (<-chan AgentEvent, func()) {
	ch := make(chan AgentEvent, subscriberBufferSize)
	b.mu.Lock()
	if b.subscribers == nil {
		b.subscribers = make(map[uint64]chan AgentEvent)
	}
	id := b.nextID
	b.nextID++
	b.subscribers[id] = ch
	b.mu.Unlock()

	unsubscribe := func() {
		b.mu.Lock()
		if existing, ok := b.subscribers[id]; ok {
			delete(b.subscribers, id)
			close(existing)
		}
		b.mu.Unlock()
	}
	return ch, unsubscribe
}
