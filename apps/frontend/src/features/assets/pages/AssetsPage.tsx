import { ArrowLeft, Paperclip, Plus, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
} from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatApiError } from "@/lib/api";
import type { ContextSpace } from "@/types/api/contextSpaces";
import type { AssetDTO } from "@/types/api/assets";
import { AssetCard } from "../components/AssetCard";
import { AssetFormDialog } from "../components/AssetFormDialog";
import { useAssetMutations, useAssetsListQuery } from "../hooks/useAssets";
import { useAssetsStore } from "../store/useAssetsStore";

export interface AssetsPageProps {
  workspaceId: string;
  space: ContextSpace;
  onBack: () => void;
}

export function AssetsPage({ workspaceId, space, onBack }: AssetsPageProps) {
  const includeArchived = useAssetsStore((s) => s.includeArchived);
  const searchQuery = useAssetsStore((s) => s.searchQuery);
  const setIncludeArchived = useAssetsStore((s) => s.setIncludeArchived);
  const setSearchQuery = useAssetsStore((s) => s.setSearchQuery);

  const [createOpen, setCreateOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AssetDTO | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const spaceArchived = space.status === "archived";

  const assetsQuery = useAssetsListQuery(workspaceId, space.id, includeArchived);
  const { createMutation, archiveMutation, restoreMutation } =
    useAssetMutations(workspaceId, space.id);

  const assets = assetsQuery.data ?? [];
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredAssets = normalizedQuery
    ? assets.filter(
        (a) =>
          a.file_name.toLowerCase().includes(normalizedQuery) ||
          a.mime_type.toLowerCase().includes(normalizedQuery) ||
          a.storage_key.toLowerCase().includes(normalizedQuery),
      )
    : assets;

  const anyBusy =
    createMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBack}
              aria-label="Back to Context Spaces"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Spaces
            </Button>
            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--md-sys-color-outline-variant)]"
            />
            <span className="truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {space.name}
            </span>
            {spaceArchived ? (
              <Badge variant="default">Space Archived</Badge>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Assets & References
          </h1>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Content-addressed asset metadata registered inside this Context Space.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={assetsQuery.isFetching}
            onClick={() => void assetsQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={spaceArchived}
            onClick={() => {
              setMutationError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Register Asset
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search assets"
            placeholder="Search by file name, MIME type, or key…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <Switch
            checked={includeArchived}
            onCheckedChange={setIncludeArchived}
            aria-label="Show archived assets"
          />
          Show archived
        </label>
      </div>

      {mutationError && !createOpen && !archiveTarget ? (
        <ErrorState message={mutationError} />
      ) : null}

      {assetsQuery.isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Loading assets…
          </CardContent>
        </Card>
      ) : assetsQuery.isError ? (
        <ErrorState
          message={formatApiError(assetsQuery.error)}
          onRetry={() => void assetsQuery.refetch()}
        />
      ) : filteredAssets.length === 0 ? (
        <EmptyState
          icon={Paperclip}
          title={
            searchQuery.trim()
              ? "No assets match your search"
              : "No assets registered yet"
          }
          description={
            searchQuery.trim()
              ? "Try clearing your search filter or enabling archived assets."
              : "Register asset metadata (storage key, MIME type, SHA-256 checksum) scoped to this Context Space."
          }
          action={
            !searchQuery.trim() && !spaceArchived ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setMutationError(null);
                  setCreateOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Register First Asset
              </Button>
            ) : null
          }
        />
      ) : (
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}
        >
          {filteredAssets.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              busy={anyBusy}
              spaceArchived={spaceArchived}
              onArchive={(target) => {
                setMutationError(null);
                setArchiveTarget(target);
              }}
              onRestore={(target) => {
                setMutationError(null);
                restoreMutation.mutate(target.id, {
                  onError: (err) => setMutationError(formatApiError(err)),
                });
              }}
            />
          ))}
        </div>
      )}

      <AssetFormDialog
        open={createOpen}
        pending={createMutation.isPending}
        errorMessage={mutationError}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setCreateOpen(false);
          }
        }}
        onSubmit={(values) => {
          setMutationError(null);
          createMutation.mutate(values, {
            onSuccess: () => setCreateOpen(false),
            onError: (err) => setMutationError(formatApiError(err)),
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Asset?"
        description={
          archiveTarget
            ? `"${archiveTarget.file_name}" will be hidden from active lists. References remain intact and it can be restored anytime.`
            : ""
        }
        confirmLabel="Archive Asset"
        pendingLabel="Archiving…"
        destructive
        pending={archiveMutation.isPending}
        errorMessage={mutationError}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setArchiveTarget(null);
          }
        }}
        onConfirm={() => {
          if (!archiveTarget) return;
          archiveMutation.mutate(archiveTarget.id, {
            onSuccess: () => setArchiveTarget(null),
            onError: (err) => setMutationError(formatApiError(err)),
          });
        }}
      />
    </div>
  );
}
