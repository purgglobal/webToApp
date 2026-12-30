import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import generateModule from "@babel/generator";
import * as t from "@babel/types";
import { formatCode } from "purg-core";

const generate = generateModule.default ?? generateModule;

function ensureReactNativeImports(ast, names) {
  const existing = ast.program.body.find((node) => node.type === "ImportDeclaration"
    && node.source.value === "react-native");
  const specifiers = names.map((name) => t.importSpecifier(t.identifier(name), t.identifier(name)));
  if (existing) existing.specifiers = specifiers;
  else ast.program.body.unshift(t.importDeclaration(specifiers, t.stringLiteral("react-native")));

  const reactImport = ast.program.body.find((node) => node.type === "ImportDeclaration"
    && node.source.value === "react");
  if (!reactImport) {
    ast.program.body.unshift(t.importDeclaration([t.importDefaultSpecifier(t.identifier("React"))], t.stringLiteral("react")));
  }
}

export async function generateExpoProject(model, outputDir) {
  await mkdir(outputDir, { recursive: true });
  if (model.mode === "webview") {
    const appCode = (await formatCode(`
      import React from "react";
      import { StyleSheet, View } from "react-native";
      import { WebView } from "react-native-webview";

      export default function App() {
        return (
          <View style={styles.container}>
            <WebView
              source={{ html: ${JSON.stringify(model.html)} }}
              originWhitelist={[]}
              javaScriptEnabled={false}
              setSupportMultipleWindows={false}
            />
          </View>
        );
      }

      const styles = StyleSheet.create({
        container: { flex: 1, backgroundColor: "#ffffff" },
      });
    `, { language: "jsx" })).code;
    await writeFile(path.join(outputDir, "App.js"), appCode, "utf8");
    await writeGeneratedProjectFiles(outputDir, model);
    return { appCode, files: ["App.js", "package.json", "app.json", "eslint.config.js", "README.md"] };
  }

  const ast = model.ast;
  ensureReactNativeImports(ast, model.nativeImports);
  ast.program.body.push(model.stylesSource ? requireStyleDeclaration(model) : t.emptyStatement());

  const generated = generate(ast, { retainLines: false, comments: true }).code;
  const appCode = (await formatCode(generated, { language: "jsx" })).code;
  await writeFile(path.join(outputDir, "App.js"), appCode, "utf8");
  for (const moduleFile of model.moduleFiles) {
    const generatedModule = generate(moduleFile.ast, { retainLines: false, comments: true }).code;
    const formattedModule = (await formatCode(generatedModule, { language: "jsx" })).code;
    const outputFile = path.join(outputDir, "components", path.basename(moduleFile.source));
    await mkdir(path.dirname(outputFile), { recursive: true });
    await writeFile(outputFile, formattedModule, "utf8");
  }
  for (const assetFile of model.assetFiles ?? []) {
    const sourceFile = assetFile.absolute;
    if (!sourceFile) continue;
    const outputAsset = path.join(outputDir, "assets", assetFile.relative);
    await mkdir(path.dirname(outputAsset), { recursive: true });
    await writeFile(outputAsset, await readFile(sourceFile));
  }
  await writeGeneratedProjectFiles(outputDir, model);
  return {
    appCode,
    files: [
      "App.js",
      ...model.moduleFiles.map((moduleFile) => `components/${path.basename(moduleFile.source)}`),
      ...(model.assetFiles ?? []).map((asset) => `assets/${asset.relative}`),
      "package.json",
      "app.json",
      "eslint.config.js",
      "README.md",
    ],
  };
}

async function writeGeneratedProjectFiles(outputDir, model) {
  await writeFile(path.join(outputDir, "package.json"), `${JSON.stringify({
    name: "converted-expo-app",
    version: "1.0.0",
    private: true,
    type: "module",
    main: "node_modules/expo/AppEntry",
    scripts: {
      start: "expo start",
      android: "expo start --android",
      ios: "expo start --ios",
      web: "expo start --web",
      lint: "eslint .",
      bundle: "npx expo export --platform all",
    },
    dependencies: {
      expo: "~54.0.0",
      react: "19.1.0",
      "react-dom": "19.1.0",
      "react-native": "0.81.5",
      "react-native-web": "0.21.0",
      "@expo/metro-runtime": "~6.1.0",
      "react-native-webview": "~13.16.0",
      ...generatedDependenciesForBrowserApis(model.webApis ?? []),
      ...generatedDependenciesForAuth(model.authMigration ?? []),
    },
    devDependencies: {
      eslint: "^9.39.2",
    },
  }, null, 2)}\n`, "utf8");
  await writeFile(path.join(outputDir, "app.json"), `${JSON.stringify({
    expo: {
      name: "Converted Expo App",
      slug: "converted-expo-app",
      version: "1.0.0",
      platforms: ["ios", "android", "web"],
    },
  }, null, 2)}\n`, "utf8");
  await writeFile(path.join(outputDir, "eslint.config.js"), `export default [{
  files: ["**/*.js"],
  languageOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
}];
`, "utf8");
  await writeFile(path.join(outputDir, "README.md"), "# Converted Expo App\n\nGenerated by WebsiteToApp.\n", "utf8");
}

function requireStyleDeclaration(model) {
  const declarations = Object.entries(model.styles).map(([name, style]) => t.objectProperty(
    t.identifier(name),
    t.objectExpression(Object.entries(style).map(([key, value]) => t.objectProperty(
      t.identifier(key),
      typeof value === "number" ? t.numericLiteral(value) : t.stringLiteral(String(value)),
    ))),
  ));
  return t.variableDeclaration("const", [t.variableDeclarator(
    t.identifier("styles"),
    t.callExpression(t.memberExpression(t.identifier("StyleSheet"), t.identifier("create")), [
      t.objectExpression(declarations),
    ]),
  )]);
}

export function generatedDependenciesForAuth(authMigration) {
  return authMigration?.length ? { "expo-secure-store": "~15.0.0" } : {};
}

export function generatedDependenciesForBrowserApis(webApis) {
  const dependencies = {};
  if (webApis.includes("localStorage") || webApis.includes("sessionStorage")) {
    dependencies["@react-native-async-storage/async-storage"] = "~2.2.0";
  }
  return dependencies;
}
