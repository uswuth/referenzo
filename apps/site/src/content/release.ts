export type PlatformStatus = "available" | "planned";

export type Platform = {
  id: string;
  name: string;
  arch: string;
  status: PlatformStatus;
  note: string;
};

export const RELEASE = {
  version: "No public release",
  status: "in-development",
  summary: "Public desktop builds are not available yet. This page tracks release readiness honestly and will only expose verified downloads.",
  checksumNote: "Checksums and signatures will be published with the first verified public release.",
  notes: [] as string[],
};

export const PLATFORMS: Platform[] = [
  { id: "windows", name: "Windows", arch: "x64 / ARM64 (planned)", status: "planned", note: "Installer not published." },
  { id: "macos", name: "macOS", arch: "Apple Silicon / Intel (planned)", status: "planned", note: "Signed build not published." },
  { id: "linux", name: "Linux", arch: "AppImage / deb (planned)", status: "planned", note: "Package not published." },
];

export const SYSTEM_REQUIREMENTS = [
  "64-bit operating system",
  "8 GB RAM recommended for graph-heavy workspaces",
  "GPU/browser support required for the 3D graph preview in web/docs",
  "Internet access only for integrations you explicitly configure",
];

export const INSTALL_GUIDANCE = [
  "Wait for a verified public release on this page.",
  "Download only the artifact listed for your platform.",
  "Verify checksum/signature before install when provided.",
  "Review release notes for migration or compatibility changes.",
];
