import path from "node:path";
import { mkdir } from "node:fs/promises";
import { scan } from "./scanner.js";
import { assertDistinctLocations } from "./security.js";
import { transformReactFiles, transformHtmlFiles } from "./transformer.js";
import { generateExpoProject } from "./generator.js";
import { discoverProject } from "./discovery.js";
import { buildModuleGraph } from "./moduleGraph.js";
import { mapBrowserApis } from "./browserApis.js";
import { validateGeneratedProject } from "./validator.js";

export async function convert(inputDir, outputDir, options = {}) {
  const input = path.resolve(inputDir);
  const output = path.resolve(outputDir);
  assertDistinctLocations(input, output);
  await mkdir(output, { recursive: true });

  const files = await scan(input);
  const cache = options.cache ?? new Map();
  const parsed = await Promise.all(files.map(async (file) => {
    const key = `${file.relative}:${file.contents?.length ?? 0}:${file.contents ?? ""}`;
    if (cache.has(key)) return cache.get(key);
    const result = { file, parsedAt: Date.now() };
    cache.set(key, result);
    return result;
  }));

  const sourceFiles = parsed.map((entry) => entry.file);
  const project = discoverProject(input, sourceFiles);
  project.moduleGraph = buildModuleGraph(sourceFiles, project.reactEntry);
  const model = sourceFiles.some((file) => /\.(jsx|tsx|js|ts)$/i.test(file.relative))
    ? await transformReactFiles(sourceFiles, { entry: project.reactEntry })
    : await transformHtmlFiles(sourceFiles, { entry: project.htmlEntry });
  const generated = await generateExpoProject(model, output);
  const validation = await validateGeneratedProject(output);

  const report = {
    inputDir: input,
    outputDir: output,
    sourceFiles: files.length,
    project,
    model: {
      components: model.components,
      pages: model.pages,
      layouts: model.layouts,
      routes: model.routes,
      providers: model.providers,
      hooks: model.hooks,
      state: model.state,
      events: model.events,
      forms: model.forms,
      assets: model.assets,
      webApis: model.webApis,
      browserApiMappings: mapBrowserApis(model.webApis),
      authStorage: model.authStorage,
      authMigration: model.authMigration,
    },
    generatedFiles: generated.files,
    approximations: model.approximations,
    unsupported: model.unsupported,
    secrets: model.secrets,
    warnings: [],
    validation,
  };
  if (model.secrets.length) {
    report.warnings.push("Hardcoded secrets detected. Move authentication tokens to Expo SecureStore.");
  }
  return report;
}

export { convert as default };
