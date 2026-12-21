import { fileURLToPath } from "node:url";

export function managerEntries(entry = []) {
  return [...entry, fileURLToPath(new URL("./manager.tsx", import.meta.url))];
}
