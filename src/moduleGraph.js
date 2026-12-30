import path from "node:path";
import traverseModule from "@babel/traverse";
import { parseJavaScript } from "./parser.js";

const traverse = traverseModule.default ?? traverseModule;
const SOURCE_EXTENSIONS = [".js", ".jsx", ".ts", ".tsx"];
const JAVASCRIPT_EXTENSIONS = new Set(SOURCE_EXTENSIONS);

function resolveLocalImport(fromFile, specifier) {
  if (!specifier.startsWith(".")) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  const candidates = [
    base,
    ...SOURCE_EXTENSIONS.map((extension) => `${base}${extension}`),
    ...SOURCE_EXTENSIONS.map((extension) => path.posix.join(base, `index${extension}`)),
  ];
  return candidates;
}

export function buildModuleGraph(files, entry) {
  const byRelative = new Map(files.map((file) => [file.relative, file]));
  const nodes = new Map();
  const queue = entry ? [entry] : [];
  const visited = new Set();

  while (queue.length) {
    const relative = queue.shift();
    if (!relative || visited.has(relative)) continue;
    visited.add(relative);
    const file = byRelative.get(relative);
    if (!file) continue;

    const node = { file: relative, imports: [], unresolved: [], errors: [] };
    if (!JAVASCRIPT_EXTENSIONS.has(path.posix.extname(relative))) {
      nodes.set(relative, node);
      continue;
    }
    try {
      const ast = parseJavaScript(file.contents, relative).ast;
      traverse(ast, {
        ImportDeclaration(nodePath) {
          const specifier = nodePath.node.source.value;
          const candidates = resolveLocalImport(relative, specifier);
          if (!candidates) {
            node.imports.push({ specifier, resolved: null, external: true });
            return;
          }
          const resolved = candidates.find((candidate) => byRelative.has(candidate)) ?? null;
          node.imports.push({ specifier, resolved, external: false });
          if (resolved) queue.push(resolved);
          else node.unresolved.push(specifier);
        },
        ExportNamedDeclaration(nodePath) {
          const source = nodePath.node.source?.value;
          if (!source) return;
          const candidates = resolveLocalImport(relative, source);
          const resolved = candidates?.find((candidate) => byRelative.has(candidate)) ?? null;
          node.imports.push({ specifier: source, resolved, external: false });
          if (resolved) queue.push(resolved);
          else node.unresolved.push(source);
        },
        ExportAllDeclaration(nodePath) {
          const source = nodePath.node.source.value;
          const candidates = resolveLocalImport(relative, source);
          const resolved = candidates?.find((candidate) => byRelative.has(candidate)) ?? null;
          node.imports.push({ specifier: source, resolved, external: false });
          if (resolved) queue.push(resolved);
          else node.unresolved.push(source);
        },
      });
    } catch (error) {
      node.errors.push(error instanceof Error ? error.message : String(error));
    }
    nodes.set(relative, node);
  }

  const graphNodes = [...nodes.values()];
  return {
    entry,
    nodes: graphNodes,
    edges: graphNodes.flatMap((node) => node.imports
      .filter((item) => item.resolved)
      .map((item) => ({ from: node.file, to: item.resolved, specifier: item.specifier }))),
  };
}
