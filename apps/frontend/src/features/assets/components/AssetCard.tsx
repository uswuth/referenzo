import { Archive, ArchiveRestore, FileText, Hash, HardDrive } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatByteSize } from "@/lib/assets/formatByteSize";
import type { AssetDTO } from "@/types/api/assets";

export interface AssetCardProps {
  asset: AssetDTO;
  busy?: boolean;
  spaceArchived?: boolean;
  onArchive: (asset: AssetDTO) => void;
  onRestore: (asset: AssetDTO) => void;
}

export function AssetCard({
  asset,
  busy = false,
  spaceArchived = false,
  onArchive,
  onRestore,
}: AssetCardProps) {
  const archived = asset.status === "archived";

  return (
    <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)]">
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 truncate text-base text-[var(--md-sys-color-on-surface)]">
              <FileText
                className="h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
                aria-hidden="true"
              />
              <span className="truncate">{asset.file_name}</span>
            </CardTitle>
            <CardDescription className="mt-0.5 truncate font-mono text-[11px] tabular-nums">
              {asset.mime_type} · v{asset.asset_version}
            </CardDescription>
          </div>
          <Badge variant={archived ? "default" : "success"} className="shrink-0">
            {archived ? "Archived" : "Active"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <dl className="grid gap-1.5 font-mono text-[11px]">
          <div className="flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)]">
            <HardDrive className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{asset.storage_key}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[var(--md-sys-color-on-surface-variant)]">
            <span className="flex min-w-0 items-center gap-1.5">
              <Hash className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {asset.sha256_checksum.slice(0, 16)}…
              </span>
            </span>
            <span className="shrink-0 tabular-nums text-[var(--md-sys-color-on-surface)]">
              {formatByteSize(asset.byte_size)}
            </span>
          </div>
        </dl>

        <div className="flex items-center justify-end border-t border-[var(--md-sys-color-outline-variant)] pt-3">
          {!archived ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy || spaceArchived}
              onClick={() => onArchive(asset)}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Archive
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || spaceArchived}
              onClick={() => onRestore(asset)}
            >
              <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
              Restore
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
