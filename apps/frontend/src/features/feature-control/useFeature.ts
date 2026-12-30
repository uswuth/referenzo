import { FEATURE_REGISTRY } from "./registry";
import type { FeatureDecision, FeatureId } from "./types";

/**
 * Central feature-access integration point for product/application components.
 * Currently backed by static registry defaults; future remote evaluators or
 * backend entitlement checks can replace this implementation in one place.
 */
export function useFeature(id: FeatureId): FeatureDecision {
  const metadata = FEATURE_REGISTRY[id];

  if (!metadata) {
    return {
      id,
      enabled: false,
      reason: "unknown",
      message: "This feature is not registered.",
    };
  }

  if (metadata.defaultEnabled) {
    return { id, enabled: true };
  }

  return {
    id,
    enabled: false,
    reason: "coming_soon",
    message: `${metadata.label} is not enabled in this build yet.`,
  };
}
