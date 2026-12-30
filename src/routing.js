export function discoverRoutes(files, metadata) {
  const routes = [];
  const sourceRoutes = files.filter((file) => /\.(jsx|tsx|js|ts)$/i.test(file.relative));

  for (const file of sourceRoutes) {
    const pathMatches = file.contents.matchAll(/\b(?:path|route)\s*[:=]\s*["'`]([^"'`]+)["'`]/g);
    for (const match of pathMatches) routes.push({ path: match[1], file: file.relative, kind: "declaration" });
  }

  for (const route of metadata.routes) {
    if (!routes.some((item) => item.path === route)) {
      routes.push({ path: route, file: null, kind: "component" });
    }
  }
  return routes;
}

export function routeApproximation(routes) {
  if (!routes.length) return [];
  return ["React Router/Next routing requires Expo Router or React Navigation mapping",
    `Detected ${routes.length} route declaration(s); native route files were not generated`];
}
