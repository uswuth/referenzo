import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { VerificationDecisionTarget } from "@/types/api/verification";

export type VerificationDialogAction = "propose" | VerificationDecisionTarget;

export interface VerificationDecisionDialogProps {
  open: boolean;
  action: VerificationDialogAction | null;
  nodeName: string;
  nodeVersion: number;
  pending: boolean;
  errorMessage: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

const ACTION_COPY: Record<
  VerificationDialogAction,
  {
    title: string;
    description: (name: string, version: number) => string;
    confirmLabel: string;
    placeholder: string;
    buttonVariant: "default" | "tonal" | "destructive";
  }
> = {
  propose: {
    title: "Submit for Verification Review",
    description: (name, version) =>
      `Move "${name}" (v${version}) into Needs Review. A human reviewer must verify it before it becomes Verified.`,
    confirmLabel: "Submit for Review",
    placeholder: "Summarize what changed or what reviewers should check…",
    buttonVariant: "tonal",
  },
  verified: {
    title: "Mark Node as Verified",
    description: (name, version) =>
      `Record human verification for "${name}" at v${version}. If its content is edited later, the backend will automatically move it back to Needs Review.`,
    confirmLabel: "Verify v" + "{v}",
    placeholder: "Evidence, test reference, or rationale supporting verification…",
    buttonVariant: "default",
  },
  needs_review: {
    title: "Return to Needs Review",
    description: (name, version) =>
      `Move "${name}" (v${version}) back into the Needs Review queue for further human checks.`,
    confirmLabel: "Move to Needs Review",
    placeholder: "Explain what still needs review or clarification…",
    buttonVariant: "tonal",
  },
  deprecated: {
    title: "Deprecate Node Verification",
    description: (name, version) =>
      `Mark "${name}" (v${version}) as Deprecated. Agents and reviewers will see that this revision is superseded or no longer authoritative.`,
    confirmLabel: "Mark Deprecated",
    placeholder: "Reason for deprecation and replacement reference, if any…",
    buttonVariant: "destructive",
  },
};

function ActionIcon({ action }: { action: VerificationDialogAction }) {
  switch (action) {
    case "verified":
      return <CheckCircle2 className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />;
    case "deprecated":
      return <Ban className="h-4 w-4 text-[var(--md-sys-color-error)]" aria-hidden="true" />;
    default:
      return <Clock className="h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />;
  }
}

export function VerificationDecisionDialog({
  open,
  action,
  nodeName,
  nodeVersion,
  pending,
  errorMessage,
  onOpenChange,
  onConfirm,
}: VerificationDecisionDialogProps) {
  const [reason, setReason] = useState("");
  const copy = action ? ACTION_COPY[action] : null;
  const trimmedLength = reason.trim().length;
  const tooLong = trimmedLength > 1000;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setReason("");
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open && Boolean(copy)} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {copy && action ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ActionIcon action={action} />
                {copy.title}
              </DialogTitle>
              <DialogDescription>{copy.description(nodeName, nodeVersion)}</DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="verification-decision-reason"
                  className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
                >
                  Evidence / rationale{" "}
                  <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
                    (recommended)
                  </span>
                </label>
                <Textarea
                  id="verification-decision-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={copy.placeholder}
                  rows={4}
                  disabled={pending}
                  maxLength={1050}
                />
                <div className="flex items-center justify-between text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  <span>Recorded in the immutable verification audit log.</span>
                  <span className={tooLong ? "text-[var(--md-sys-color-error)]" : ""}>
                    {trimmedLength}/1000
                  </span>
                </div>
              </div>

              {action === "verified" ? (
                <div className="flex items-start gap-2 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  <span>
                    Agents are forbidden from deciding verification state. Only authorized
                    human reviewers can record this transition.
                  </span>
                </div>
              ) : null}

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
                >
                  {errorMessage}
                </div>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={copy.buttonVariant}
                disabled={pending || tooLong}
                onClick={() => onConfirm(reason.trim())}
              >
                {pending
                  ? "Saving…"
                  : action === "verified"
                    ? `Verify v${nodeVersion}`
                    : copy.confirmLabel}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
