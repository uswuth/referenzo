/**
 * Canonical feature identifiers for Referenzo product capabilities.
 * UI primitives in `src/components/ui/` must NEVER depend on this module.
 */
export type FeatureId =
  | "context_spaces"
  | "context_graph"
  | "directives"
  | "assets"
  | "proposals"
  | "verification"
  | "observatory"
  | "git_integration"
  | "collaboration";

export type FeatureUnavailableReason =
  | "disabled"
  | "coming_soon"
  | "not_entitled"
  | "not_configured"
  | "unknown";

export interface FeatureMetadata {
  id: FeatureId;
  label: string;
  description: string;
  defaultEnabled: boolean;
}

export interface FeatureDecision {
  id: FeatureId;
  enabled: boolean;
  reason?: FeatureUnavailableReason;
  message?: string;
}
