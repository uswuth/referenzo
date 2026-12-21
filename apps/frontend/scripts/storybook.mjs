#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const USAGE = `Usage: pnpm storybook <command> [storybook options]

Commands:
  dev      Start the Storybook dev server (default, port 6006)
  build    Build a static Storybook into ./storybook-static

Examples:
  pnpm storybook
  pnpm storybook dev
  pnpm storybook dev --port 6007
  pnpm storybook build
`;

const [command, ...rest] = process.argv.slice(2);

if (command === "help" || command === "--help" || command === "-h") {
  console.log(USAGE);
  process.exit(0);
}

const hasPort = rest.some(
  (arg) => arg === "-p" || arg === "--port" || arg.startsWith("--port="),
);

let args;
switch (command) {
  case undefined:
  case "dev":
    args = ["dev", ...(hasPort ? [] : ["-p", "6006"]), ...rest];
    break;
  case "build":
    args = ["build", ...rest];
    break;
  default:
    console.error(`Unknown command: ${command}\n`);
    console.error(USAGE);
    process.exit(1);
}

const dispatcher = path.join(
  import.meta.dirname,
  "..",
  "node_modules",
  "storybook",
  "dist",
  "bin",
  "dispatcher.js",
);

const localBin = path.join(
  import.meta.dirname,
  "..",
  "node_modules",
  ".bin",
  process.platform === "win32" ? "storybook.cmd" : "storybook",
);

const [bin, binArgs] = existsSync(dispatcher)
  ? [process.execPath, [dispatcher, ...args]]
  : existsSync(localBin)
    ? [localBin, args]
    : ["storybook", args];

const child = spawn(bin, binArgs, {
  stdio: "inherit",
  shell: process.platform === "win32" && bin === "storybook",
});

child.on("error", (error) => {
  console.error(`Failed to run Storybook: ${error.message}`);
  process.exit(1);
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
