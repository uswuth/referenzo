import { Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FEATURE_REGISTRY } from "./registry";
import type { FeatureDecision } from "./types";

interface FeatureUnavailableProps {
  decision: FeatureDecision;
}

export function FeatureUnavailable({ decision }: FeatureUnavailableProps) {
  const metadata = FEATURE_REGISTRY[decision.id];
  const title = metadata ? `${metadata.label} unavailable` : "Feature unavailable";
  const message =
    decision.message ?? "This capability is currently disabled or unavailable in this environment.";

  return (
    <Card className="border-dashed">
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]">
          <Lock className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{message}</CardDescription>
        </div>
      </CardHeader>
      {metadata ? (
        <CardContent>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {metadata.description}
          </p>
        </CardContent>
      ) : null}
    </Card>
  );
}
