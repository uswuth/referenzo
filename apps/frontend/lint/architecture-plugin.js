import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const SRC_MARKER = "/apps/frontend/src/";

function toSrcPath(filename) {
  const normalized = filename.replace(/\\/g, "/");
  const markerIndex = normalized.indexOf(SRC_MARKER);
  if (markerIndex !== -1) {
    return normalized.slice(markerIndex + SRC_MARKER.length);
  }
  const srcIndex = normalized.lastIndexOf("/src/");
  if (srcIndex !== -1) {
    return normalized.slice(srcIndex + "/src/".length);
  }
  return normalized.replace(/^\.?\//, "");
}

function getImportSpec(node) {
  if (node.type === "ImportExpression") {
    return node.source?.type === "Literal" && typeof node.source.value === "string"
      ? node.source.value
      : null;
  }
  return typeof node.source?.value === "string" ? node.source.value : null;
}

function reportNode(node) {
  return node.source && typeof node.source === "object" ? node.source : node;
}

function resolveInternalPath(sourcePath, spec) {
  let raw;
  if (spec.startsWith("@/")) {
    raw = spec.slice(2);
  } else if (spec.startsWith(".")) {
    const slashIndex = sourcePath.lastIndexOf("/");
    const sourceDir = slashIndex === -1 ? "" : sourcePath.slice(0, slashIndex);
    raw = `${sourceDir}/${spec}`;
  } else {
    return null;
  }

  const parts = raw.split("?")[0].split("/");
  const normalized = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      normalized.pop();
    } else {
      normalized.push(part);
    }
  }
  return normalized.join("/");
}

function checkImportNodes(context, checkSpec) {
  const visit = (node) => {
    const spec = getImportSpec(node);
    if (spec) checkSpec(spec, node);
  };

  return {
    ImportDeclaration: visit,
    ExportNamedDeclaration: visit,
    ExportAllDeclaration: visit,
    ImportExpression: visit,
  };
}

const SHARED_LAYERS_WITHOUT_DOMAIN_IMPORTS = [
  "components/",
  "hooks/",
  "lib/",
  "services/",
  "site/",
  "store/",
  "types/",
];

const noSharedToDomain = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Shared layers must not depend on product domain modules in features/.",
    },
  },
  create(context) {
    const sourcePath = toSrcPath(context.filename);
    if (!SHARED_LAYERS_WITHOUT_DOMAIN_IMPORTS.some((layer) => sourcePath.startsWith(layer))) {
      return {};
    }

    return checkImportNodes(context, (spec, node) => {
      const target = resolveInternalPath(sourcePath, spec);
      if (target === "features" || target?.startsWith("features/")) {
        context.report({
          node: reportNode(node),
          message:
            "Layer violation: shared modules must not import features/. Promote the needed code into components/, hooks/, lib/, services/, store/, or types/ instead.",
        });
      }
    });
  },
});

const noDeepFeatureImport = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Cross-feature imports must use the target feature's public barrel, never an internal path.",
    },
  },
  create(context) {
    const sourcePath = toSrcPath(context.filename);
    if (!sourcePath.startsWith("features/")) {
      return {};
    }
    const sourceMatch = /^features\/([^/]+)\//.exec(sourcePath);
    const sourceFeature = sourceMatch ? sourceMatch[1] : null;

    return checkImportNodes(context, (spec, node) => {
      const target = resolveInternalPath(sourcePath, spec);
      const targetMatch = /^features\/([^/]+)\/(.+)$/.exec(target ?? "");
      if (!targetMatch) return;

      const [, targetFeature, targetRemainder] = targetMatch;
      if (sourceFeature && targetFeature === sourceFeature) return;
      if (!targetRemainder) return;

      context.report({
        node: reportNode(node),
        message: `Cross-feature deep import is not allowed: "${spec}". Import the public barrel "@/features/${targetFeature}" instead, or promote shared code to a layer first.`,
      });
    });
  },
});

const noTypesToRuntime = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "The types/ layer must stay dependency-free from runtime layers and product domains.",
    },
  },
  create(context) {
    const sourcePath = toSrcPath(context.filename);
    if (!sourcePath.startsWith("types/")) {
      return {};
    }

    return checkImportNodes(context, (spec, node) => {
      const target = resolveInternalPath(sourcePath, spec);
      if (target === null || target.startsWith("types/")) return;

      context.report({
        node: reportNode(node),
        message: `Layer violation: types/ must not import runtime module "${spec}". Define shared schemas/types in types/ and let runtime layers depend on them.`,
      });
    });
  },
});

const noDirectTransport = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Only the HTTP/API layers may import transport clients or the raw services/http module.",
    },
  },
  create(context) {
    const sourcePath = toSrcPath(context.filename);
    const transportOwner =
      sourcePath === "lib/api.ts" ||
      sourcePath.startsWith("services/http/") ||
      sourcePath.startsWith("services/api/");
    const isTestFile = /\.(test|spec)\.(ts|tsx)$/.test(sourcePath);
    if (transportOwner || isTestFile) {
      return {};
    }

    return checkImportNodes(context, (spec, node) => {
      const target = resolveInternalPath(sourcePath, spec);
      const isRawHttp =
        target === "services/http" ||
        target?.startsWith("services/http/") ||
        spec === "axios" ||
        spec.startsWith("axios/");
      if (!isRawHttp) return;

      context.report({
        node: reportNode(node),
        message:
          "Layer violation: UI, domain, and shared code must not import transport clients directly. Call a typed endpoint module in services/api/ through a hook instead.",
      });
    });
  },
});

export default definePlugin({
  meta: { name: "referenzo-arch" },
  rules: {
    "no-shared-to-domain": noSharedToDomain,
    "no-deep-feature-import": noDeepFeatureImport,
    "no-types-to-runtime": noTypesToRuntime,
    "no-direct-transport": noDirectTransport,
  },
});
