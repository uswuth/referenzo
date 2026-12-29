package nodes

import "github.com/gofiber/fiber/v3"

// Router owns all Context Node route definitions and receives its controller via DI.
type Router struct {
	Controller *Controller `di.inject:"contextspaces.node_controller"`
}

// RegisterRoutes mounts Context Node routes on the supplied graph nodes group.
// Static paths (/positions) are registered before parameterized paths (/:nodeId).
func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Post("/", r.Controller.CreateRoot)
	group.Get("/", r.Controller.List)
	group.Patch("/positions", r.Controller.BulkUpdatePositions)
	group.Get("/:nodeId", r.Controller.Get)
	group.Patch("/:nodeId", r.Controller.Update)
	group.Delete("/:nodeId", r.Controller.ArchiveOrDelete)
	group.Post("/:nodeId/restore", r.Controller.Restore)
	group.Post("/:nodeId/children", r.Controller.CreateChild)
	group.Get("/:nodeId/children", r.Controller.ListChildren)
	group.Get("/:nodeId/descendants", r.Controller.GetDescendants)
	group.Get("/:nodeId/ancestors", r.Controller.GetAncestors)
	group.Post("/:nodeId/move", r.Controller.Move)
	group.Get("/:nodeId/revisions", r.Controller.ListRevisions)
	group.Get("/:nodeId/revisions/:version", r.Controller.GetRevision)
	group.Put("/:nodeId/entry-point", r.Controller.SetEntryPoint)
}
