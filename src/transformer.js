import path from "node:path";
import traverseModule from "@babel/traverse";
import * as t from "@babel/types";
import { parseCss, parseJavaScript, collectReactMetadata, parseHtml, sanitizeHtmlDocument, serializeHtml } from "./parser.js";
import { createModel } from "./model.js";
import { transformComponentFile } from "./componentTransform.js";
import { resolveStyles } from "./styleResolver.js";
import { discoverRoutes, routeApproximation } from "./routing.js";
import { discoverAuthStorage, authMigrationPlan } from "./authStorage.js";

const traverse = traverseModule.default ?? traverseModule;

const ELEMENT_MAP = {
  div: "View",
  main: "View",
  section: "View",
  header: "View",
  footer: "View",
  nav: "View",
  article: "View",
  aside: "View",
  span: "Text",
  p: "Text",
  h1: "Text",
  h2: "Text",
  h3: "Text",
  h4: "Text",
  h5: "Text",
  h6: "Text",
  label: "Text",
  strong: "Text",
  em: "Text",
  button: "Pressable",
  img: "Image",
  input: "TextInput",
  textarea: "TextInput",
  form: "View",
  a: "Pressable",
};

const VALUE_PATTERN = /^(-?\d+(?:\.\d+)?)px$/;

function toReactNativeValue(value) {
  const match = String(value).trim().match(VALUE_PATTERN);
  return match ? t.numericLiteral(Number(match[1])) : t.stringLiteral(String(value).trim());
}

function propertyName(name) {
  return name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function parseStyleDeclaration(rule) {
  const style = {};
  rule.nodes?.forEach((node) => {
    if (node.type !== "decl") return;
    const name = propertyName(node.prop);
    const value = node.value.trim();
    style[name] = VALUE_PATTERN.test(value) ? Number(value.match(VALUE_PATTERN)[1]) : value;
  });
  return style;
}

function cssToStyles(css) {
  const styles = {};
  const root = parseCss(css);
  root.walkRules((rule) => {
    const selector = rule.selector.trim();
    const match = selector.match(/^\.([A-Za-z_][\w-]*)$/);
    if (!match) return;
    styles[match[1]] = parseStyleDeclaration(rule);
  });
  return styles;
}

function secretFindings(code) {
  const findings = [];
  const pattern = /\b(?:api[_-]?key|auth[_-]?token|password|secret)\s*[:=]\s*["'][^"']+["']/gi;
  for (const match of code.matchAll(pattern)) findings.push(match[0].slice(0, 80));
  return findings;
}

export async function transformReactFiles(files, options = {}) {
  const model = createModel();
  const reactFiles = files.filter((file) => /\.(jsx|tsx|js|ts)$/i.test(file.relative));
  const cssFiles = files.filter((file) => /\.css$/i.test(file.relative));
  const css = cssFiles.map((file) => file.contents).join("\n");
  model.styles = resolveStyles(files).globalStyles;
  model.assetFiles = resolveStyles(files).assets;
  model.authStorage = [];

  for (const file of reactFiles) {
    model.secrets.push(...secretFindings(file.contents).map((secret) => ({ file: file.relative, secret })));
    model.authStorage.push(...discoverAuthStorage(file.contents, file.relative));
  }
  model.authMigration = authMigrationPlan(model.authStorage);

  const entry = options.entry
    ? reactFiles.find((file) => file.relative === options.entry)
    : reactFiles.find((file) => /(?:app|main)\.(jsx|tsx)$/i.test(file.relative))
    ?? reactFiles.find((file) => /(?:app|main)\.js$/i.test(file.relative))
    ?? reactFiles[0];
  if (!entry) throw new Error(options.entry ? `React entry file not found: ${options.entry}` : "No React entry file found");

  const ast = parseJavaScript(entry.contents, entry.relative).ast;
  const metadata = collectReactMetadata(ast);
  model.components = metadata.componentNames;
  model.hooks = metadata.hooks;
  model.state = metadata.state;
  model.events = metadata.events;
  model.forms = metadata.forms;
  model.assets = metadata.assets;
  model.webApis = metadata.webApis;
  model.pages = metadata.pages;
  model.layouts = metadata.layouts;
  model.providers = metadata.providers;
  model.imports = metadata.imports;
  model.routes = discoverRoutes(files, metadata);
  model.approximations.push(...routeApproximation(model.routes));
  model.unsupported.push(...model.webApis.map((api) => `Web API "${api}" was reported for native review`));
  if (metadata.hasRouter) model.approximations.push("React Router/Next routing requires Expo Router or navigation mapping");

  const nativeImports = new Set(["StyleSheet"]);
  ast.program.body = ast.program.body.filter((node) => !(node.type === "ImportDeclaration"
    && node.source.value.endsWith(".css")));
  traverse(ast, {
    ImportDeclaration(nodePath) {
      const specifier = nodePath.node.source.value;
      if (!specifier.startsWith(".")) return;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(entry.relative), specifier));
      const moduleFile = reactFiles.find((file) => file.relative === resolved
        || [".js", ".jsx", ".ts", ".tsx"].some((extension) => file.relative === `${resolved}${extension}`));
      if (moduleFile && moduleFile.relative !== entry.relative) {
        nodePath.node.source.value = `./components/${path.posix.basename(moduleFile.relative).replace(/\.(jsx|tsx|js|ts)$/i, "")}`;
      }
    },
    JSXOpeningElement(nodePath) {
      const nameNode = nodePath.node.name;
      if (nameNode.type !== "JSXIdentifier") return;
      const nativeName = ELEMENT_MAP[nameNode.name];
      if (!nativeName) {
        model.unsupported.push(`Unknown JSX element "${nameNode.name}"`);
        return;
      }
      nameNode.name = nativeName;
      nativeImports.add(nativeName);
      if (nativeName === "Image") nativeImports.add("Image");
      const attrs = nodePath.node.attributes;
      for (const attr of attrs) {
        if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier") continue;
        if (attr.name.name === "className") {
          attr.name.name = "style";
          attr.value = t.jsxExpressionContainer(t.memberExpression(t.identifier("styles"), t.identifier(attr.value.value)));
        } else if (attr.name.name === "onClick") {
          attr.name.name = "onPress";
        } else if (attr.name.name === "onChange") {
          attr.name.name = "onChangeText";
        } else if (attr.name.name === "htmlFor") {
          attr.name.name = "accessibilityLabel";
        }
      }
    },
    JSXClosingElement(nodePath) {
      if (nodePath.node.name.type !== "JSXIdentifier") return;
      const nativeName = ELEMENT_MAP[nodePath.node.name.name];
      if (nativeName) nodePath.node.name.name = nativeName;
    },
  });

  model.nativeImports = [...nativeImports];
  model.ast = ast;
  model.entry = entry;
  model.stylesSource = css;
  model.moduleFiles = [];
  for (const file of reactFiles) {
    if (file.relative === entry.relative) continue;
    const transformed = transformComponentFile(file, files);
    model.moduleFiles.push({
      source: file.relative,
      ast: transformed.ast,
      nativeImports: transformed.nativeImports,
    });
  }
  return model;
}

export async function transformHtmlFiles(files, options = {}) {
  const model = createModel();
  model.mode = "webview";
  model.nativeImports = ["StyleSheet", "View"];
  const htmlFile = options.entry
    ? files.find((file) => file.relative === options.entry)
    : files.find((file) => /\.(html|htm)$/i.test(file.relative));
  if (!htmlFile) throw new Error("No HTML or React entry file found");

  const document = sanitizeHtmlDocument(parseHtml(htmlFile.contents));
  const cssFiles = files.filter((file) => /\.css$/i.test(file.relative));
  const inlineStyle = cssFiles.map((file) => `<style>${file.contents}</style>`).join("\n");
  const head = document.childNodes?.find((node) => node.tagName === "html")
    ?.childNodes?.find((node) => node.tagName === "head");
  if (head) head.childNodes.push({ nodeName: "#text", value: inlineStyle });
  model.html = serializeHtml(document);
  model.approximations.push("HTML JavaScript and interactive event handlers were removed for security");
  model.unsupported.push("Standalone HTML behavior was not natively mapped");
  model.entry = htmlFile;
  model.styles = {};
  model.stylesSource = "";
  return model;
}

export function reactNativeStyleExpression(styles) {
  const properties = Object.entries(styles).map(([name, declarations]) => t.objectProperty(
    t.identifier(name),
    t.objectExpression(Object.entries(declarations).map(([key, value]) => t.objectProperty(
      t.identifier(key),
      typeof value === "number" ? t.numericLiteral(value) : t.stringLiteral(String(value)),
    ))),
  ));
  return t.variableDeclaration("const", [t.variableDeclarator(
    t.identifier("styles"),
    t.callExpression(t.memberExpression(t.identifier("StyleSheet"), t.identifier("create")), [
      t.objectExpression(properties),
    ]),
  )]);
}
