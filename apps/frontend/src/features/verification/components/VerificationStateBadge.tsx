import { AlertTriangle, CheckCircle2, Clock, FileEdit, Ban } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  VERIFICATION_STATE_META,
  isVerificationStale,
} from "@/lib/verification/verificationState";
import type { VerificationState } from "@/types/api/verification";

export interface VerificationStateBadgeProps {
  state: VerificationState;
  nodeVersion?: number;
  verifiedVersion?: number | null;
  showStaleIndicator?: boolean;
}

function StateIcon({ state }: { state: VerificationState }) {
  switch (state) {
    case "verified":
      return <CheckCircle2 className="h-3 w-3" aria-hidden="true" />;
    case "needs_review":
      return <Clock className="h-3 w-3" aria-hidden="true" />;
    case "deprecated":
      return <Ban className="h-3 w-3" aria-hidden="true" />;
    default:
      return <FileEdit className="h-3 w-3" aria-hidden="true" />;
  }
}

export function VerificationStateBadge({
  state,
  nodeVersion,
  verifiedVersion,
  showStaleIndicator = true,
}: VerificationStateBadgeProps) {
  const meta = VERIFICATION_STATE_META[state];
  const stale =
    showStaleIndicator &&
    typeof nodeVersion === "number" &&
    isVerificationStale(nodeVersion, verifiedVersion);

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant={meta.badgeVariant} className="gap-1">
        <StateIcon state={state} />
        {meta.label}
      </Badge>
      {stale ? (
        <Badge
          variant="warning"
          className="gap-1"
          title={`Previously verified at v${verifiedVersion}, edited since (current v${nodeVersion})`}
        >
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          Edited since v{verifiedVersion}
        </Badge>
      ) : null}
    </span>
  );
}
