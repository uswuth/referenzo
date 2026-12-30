import { useState } from "react";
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
import type { ProposalDTO } from "@/types/api/proposals";

export type ProposalDecisionAction = "approve" | "reject" | "cancel";

export interface ProposalDecisionDialogProps {
  open: boolean;
  action: ProposalDecisionAction;
  proposal: ProposalDTO | null;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

const COPY: Record<
  ProposalDecisionAction,
  { title: string; description: string; confirm: string; pending: string; destructive: boolean }
> = {
  approve: {
    title: "Approve & Apply Proposal?",
    description:
      "The backend will atomically apply this change if the target version matches. Affected nodes will not be automatically marked as verified.",
    confirm: "Approve Proposal",
    pending: "Applying…",
    destructive: false,
  },
  reject: {
    title: "Reject Proposal?",
    description:
      "This proposal will be marked rejected and canonical context will remain unchanged.",
    confirm: "Reject Proposal",
    pending: "Rejecting…",
    destructive: true,
  },
  cancel: {
    title: "Cancel Proposal?",
    description:
      "Cancels this pending proposal without modifying canonical context.",
    confirm: "Cancel Proposal",
    pending: "Cancelling…",
    destructive: true,
  },
};

export function ProposalDecisionDialog({
  open,
  action,
  proposal,
  pending = false,
  errorMessage,
  onOpenChange,
  onConfirm,
}: ProposalDecisionDialogProps) {
  const [reason, setReason] = useState("");
  const meta = COPY[action];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{meta.title}</DialogTitle>
          <DialogDescription>
            {proposal
              ? `${proposal.operation.toUpperCase()} ${proposal.target_kind} — ${meta.description}`
              : meta.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <label
            htmlFor="proposal-decision-reason"
            className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
          >
            Reason{" "}
            <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
              (optional, recorded in audit log)
            </span>
          </label>
          <Textarea
            id="proposal-decision-reason"
            rows={3}
            maxLength={1000}
            value={reason}
            disabled={pending}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Record why this proposal was approved, rejected, or cancelled…"
          />
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
          >
            {errorMessage}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setReason("");
              onOpenChange(false);
            }}
          >
            Close
          </Button>
          <Button
            type="button"
            variant={meta.destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={() => {
              onConfirm(reason.trim());
              setReason("");
            }}
          >
            {pending ? meta.pending : meta.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
