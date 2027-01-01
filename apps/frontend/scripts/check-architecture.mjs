import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(scriptDir, "../src");
const codeExtensions = [".ts", ".tsx", ".js", ".jsx"];
const ignoredAssetExtensions = new Set([
  ".css",
  ".json",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".mp3",
  ".mp4",
  ".webm",
  ".wasm",
]);

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function toPosix(value) {
  return value.replace(/\\/g, "/");
}

const files = walk(srcRoot);
const relativeFiles = files.map((file) => toPosix(path.relative(srcRoot, file)));
const knownFiles = new Set(relativeFiles);

function resolveImport(fromFile, specifier) {
  let base;
  if (specifier.startsWith("@/")) {
    base = specifier.slice(2);
  } else if (specifier.startsWith(".")) {
    base = path.posix.normalize(
      path.posix.join(path.posix.dirname(fromFile), specifier),
    );
  } else {
    return null;
  }

  const withoutQuery = base.split("?")[0];
  const candidates = [
    withoutQuery,
    ...codeExtensions.map((extension) => `${withoutQuery}${extension}`),
    ...codeExtensions.map((extension) =>
      path.posix.join(withoutQuery, `index${extension}`),
    ),
  ];
  for (const candidate of candidates) {
    if (knownFiles.has(candidate)) return candidate;
  }
  return { unresolved: withoutQuery };
}

function isIgnoredAssetImport(specifier) {
  const clean = specifier.split("?")[0].toLowerCase();
  return [...ignoredAssetExtensions].some((extension) => clean.endsWith(extension));
}

// Lightweight lexer so import-like text inside comments, strings, and template
// literals is ignored. This intentionally supports the import/export forms used
// by this codebase rather than acting as a full JavaScript parser.
function tokenize(source) {
  const tokens = [];
  const n = source.length;
  let i = 0;

  const isIdStart = (char) => /[A-Za-z_$]/.test(char);
  const isIdPart = (char) => /[A-Za-z0-9_$]/.test(char);

  const readQuoted = (quote) => {
    let value = "";
    i += 1;
    while (i < n) {
      const char = source[i];
      if (char === "\\") {
        i += 1;
        if (i < n) {
          value += source[i];
          i += 1;
        }
        continue;
      }
      if (char === quote) {
        i += 1;
        break;
      }
      if (quote !== "`" && (char === "\n" || char === "\r")) {
        break;
      }
      value += char;
      i += 1;
    }
    return value;
  };

  while (i < n) {
    const char = source[i];

    if (/\s/.test(char)) {
      i += 1;
      continue;
    }
    if (char === "/" && source[i + 1] === "/") {
      i += 2;
      while (i < n && source[i] !== "\n") i += 1;
      continue;
    }
    if (char === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      const value = readQuoted(char);
      tokens.push({ type: char === "`" ? "template" : "string", value });
      continue;
    }
    if (isIdStart(char)) {
      const start = i;
      i += 1;
      while (i < n && isIdPart(source[i])) i += 1;
      tokens.push({ type: "identifier", value: source.slice(start, i) });
      continue;
    }
    tokens.push({ type: "punct", value: char });
    i += 1;
  }

  return tokens;
}

function extractImportSpecifiers(source) {
  const tokens = tokenize(source);
  const specifiers = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type !== "identifier") continue;

    if (token.value === "import") {
      const previous = tokens[i - 1];
      if (previous?.type === "punct" && previous.value === ".") continue;

      const next = tokens[i + 1];
      if (!next || next.type !== "string") {
        // Skip dynamic import(), import.meta, and non-module identifiers.
        if (!next || (next.type === "punct" && (next.value === "(" || next.value === "."))) {
          continue;
        }
      }
      if (next?.type === "string") {
        specifiers.push(next.value);
        continue;
      }
      for (let j = i + 1; j < tokens.length - 1; j += 1) {
        const current = tokens[j];
        if (current.type === "punct" && (current.value === ";" || current.value === "=" || current.value === "(")) {
          break;
        }
        if (
          current.type === "identifier" &&
          current.value === "from" &&
          tokens[j + 1].type === "string"
        ) {
          specifiers.push(tokens[j + 1].value);
          break;
        }
      }
      continue;
    }

    if (token.value === "export") {
      let j = i + 1;
      if (tokens[j]?.type === "identifier" && tokens[j].value === "type") {
        j += 1;
      }
      const clauseStart = tokens[j];
      if (!clauseStart || clauseStart.type !== "punct" || (clauseStart.value !== "{" && clauseStart.value !== "*")) {
        continue;
      }
      for (; j < tokens.length - 1; j += 1) {
        const current = tokens[j];
        if (current.type === "punct" && current.value === ";") break;
        if (
          current.type === "identifier" &&
          current.value === "from" &&
          tokens[j + 1].type === "string"
        ) {
          specifiers.push(tokens[j + 1].value);
          break;
        }
      }
    }
  }

  return specifiers;
}

const graph = new Map();
const unresolvedImports = [];
let resolvedEdges = 0;

for (const file of files) {
  const relativeFile = toPosix(path.relative(srcRoot, file));
  const source = fs.readFileSync(file, "utf8");
  const dependencies = new Set();

  for (const specifier of extractImportSpecifiers(source)) {
    const resolved = resolveImport(relativeFile, specifier);
    if (resolved === null) continue;
    if (typeof resolved === "object" && resolved.unresolved) {
      if (!isIgnoredAssetImport(specifier)) {
        unresolvedImports.push({
          from: relativeFile,
          specifier,
          resolved: resolved.unresolved,
        });
      }
      continue;
    }

    dependencies.add(resolved);
    resolvedEdges += 1;
  }

  graph.set(relativeFile, [...dependencies]);
}

const cycles = [];
const colors = new Map();
const stack = [];

function visit(node) {
  colors.set(node, 1);
  stack.push(node);
  for (const dependency of graph.get(node) ?? []) {
    const state = colors.get(dependency);
    if (state === 1) {
      const cycleStart = stack.indexOf(dependency);
      cycles.push([...stack.slice(cycleStart), dependency]);
    } else if (!state) {
      visit(dependency);
    }
  }
  stack.pop();
  colors.set(node, 2);
}

for (const node of graph.keys()) {
  if (!colors.get(node)) visit(node);
}

console.log("Frontend architecture check");
console.log(`  modules scanned: ${files.length}`);
console.log(`  resolved static imports: ${resolvedEdges}`);
console.log(`  unresolved code imports: ${unresolvedImports.length}`);
console.log(`  static import cycles: ${cycles.length}`);

if (unresolvedImports.length > 0) {
  console.error("\nUnresolved internal code imports:");
  for (const item of unresolvedImports) {
    console.error(`  ${item.from} -> ${item.specifier}`);
  }
}

if (cycles.length > 0) {
  console.error("\nStatic import cycles:");
  for (const cycle of cycles) {
    console.error(`  ${cycle.join("\n  -> ")}\n`);
  }
}

if (unresolvedImports.length > 0 || cycles.length > 0) {
  console.error("\nFAILED: fix the architecture issues above.");
  process.exit(1);
}

console.log("\nPASS: no unresolved internal code imports and no static import cycles.");
