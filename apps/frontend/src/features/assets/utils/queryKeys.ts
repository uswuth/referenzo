export const assetsKeys = {
  all: ["assets"] as const,
  lists: (workspaceId: string, spaceId: string) =>
    [...assetsKeys.all, "list", workspaceId, spaceId] as const,
  list: (workspaceId: string, spaceId: string, includeArchived: boolean) =>
    [...assetsKeys.lists(workspaceId, spaceId), includeArchived] as const,
  detail: (workspaceId: string, spaceId: string, assetId: string) =>
    [...assetsKeys.all, "detail", workspaceId, spaceId, assetId] as const,
};

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}
