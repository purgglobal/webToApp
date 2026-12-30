import path from "node:path";

const ENTRY_CANDIDATES = [
  "src/main.jsx",
  "src/main.tsx",
  "src/main.js",
  "src/main.ts",
  "src/index.jsx",
  "src/index.tsx",
  "src/index.js",
  "src/index.ts",
  "src/App.jsx",
  "src/App.tsx",
  "src/App.js",
  "src/App.ts",
  "app/main.jsx",
  "app/main.tsx",
  "app/main.js",
  "app/main.ts",
  "app/App.jsx",
  "app/App.tsx",
  "app/App.js",
  "app/App.ts",
  "main.jsx",
  "main.tsx",
  "main.js",
  "main.ts",
  "index.jsx",
  "index.tsx",
  "index.js",
  "index.ts",
  "App.jsx",
  "App.tsx",
  "App.js",
  "App.ts",
];

const HTML_CANDIDATES = ["index.html", "public/index.html", "src/index.html"];

function frameworkFromDependencies(dependencies) {
  if (dependencies.next) return "next";
  if (dependencies.vite) return "vite";
  if (dependencies["react-scripts"]) return "create-react-app";
  if (dependencies.expo) return "expo";
  if (dependencies["@remix-run/react"]) return "remix";
  if (dependencies["react-router-dom"]) return "react-router";
  if (dependencies.react) return "react";
  return "unknown";
}

function packageMetadata(files) {
  const manifest = files.find((file) => file.relative === "package.json");
  if (!manifest) return null;
  try {
    return JSON.parse(manifest.contents);
  } catch {
    return null;
  }
}

export function discoverProject(inputDir, files) {
  const byRelative = new Map(files.map((file) => [file.relative, file]));
  const manifest = packageMetadata(files);
  const dependencies = {
    ...(manifest?.dependencies ?? {}),
    ...(manifest?.devDependencies ?? {}),
  };
  const framework = frameworkFromDependencies(dependencies);
  const reactEntries = ENTRY_CANDIDATES.filter((candidate) => byRelative.has(candidate));
  const htmlEntries = HTML_CANDIDATES.filter((candidate) => byRelative.has(candidate));
  const packageEntries = [manifest?.main, manifest?.module]
    .filter((entry) => typeof entry === "string")
    .map((entry) => entry.replaceAll("\\", "/"))
    .filter((entry) => byRelative.has(entry));

  const reactEntry = packageEntries.find((entry) => /\.(jsx|tsx|js|ts)$/i.test(entry))
    ?? reactEntries[0]
    ?? null;
  const htmlEntry = htmlEntries[0] ?? null;

  return {
    root: path.resolve(inputDir),
    framework,
    packageManager: manifest?.packageManager ?? null,
    manifest: manifest ? {
      name: manifest.name ?? null,
      version: manifest.version ?? null,
      scripts: manifest.scripts ?? {},
    } : null,
    reactEntry,
    htmlEntry,
    reactEntries,
    htmlEntries,
  };
}
