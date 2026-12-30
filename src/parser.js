import { parse as babelParse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import * as parse5Module from "parse5";
import postcss from "postcss";

const traverse = traverseModule.default ?? traverseModule;
const parse5 = parse5Module.default ?? parse5Module;

export function serializeHtml(document) {
  return parse5.serialize(document);
}

export function sanitizeHtmlDocument(document) {
  const blockedTags = new Set(["script", "iframe", "object", "embed"]);
  const stack = [document];
  while (stack.length) {
    const node = stack.pop();
    if (node.tagName && blockedTags.has(node.tagName)) {
      if (node.parentNode) node.parentNode.childNodes = node.parentNode.childNodes.filter((child) => child !== node);
      continue;
    }
    if (node.attrs) {
      node.attrs = node.attrs.filter((attr) => !attr.name.toLowerCase().startsWith("on")
        && !["srcdoc", "src"].includes(attr.name.toLowerCase()));
    }
    if (node.childNodes) stack.push(...node.childNodes);
  }
  return document;
}

export function parseJavaScript(code, file) {
  const ast = babelParse(code, {
    sourceType: "module",
    plugins: ["jsx", "typescript", "classProperties", "objectRestSpread"],
  });
  return { ast, file };
}

export function parseHtml(code) {
  return parse5.parse(code);
}

export function parseCss(code) {
  return postcss.parse(code);
}

export function collectReactMetadata(ast) {
  const metadata = {
    components: [],
    imports: [],
    hasRouter: false,
    webApis: [],
    hooks: [],
    state: [],
    events: [],
    forms: [],
    assets: [],
    routes: [],
    pages: [],
    layouts: [],
    providers: [],
  };
  const componentNames = new Set();
  traverse(ast, {
    ImportDeclaration(nodePath) {
      metadata.imports.push(nodePath.node.source.value);
      if (/react-router|next\/router|expo-router/.test(nodePath.node.source.value)) metadata.hasRouter = true;
      for (const specifier of nodePath.node.specifiers) {
        if (specifier.type === "ImportSpecifier" && specifier.imported.type === "Identifier") {
          const name = specifier.imported.name;
          if (/^use[A-Z]/.test(name)) metadata.hooks.push(name);
        }
      }
    },
    JSXOpeningElement(nodePath) {
      const name = nodePath.node.name;
      if (name.type === "JSXIdentifier") {
        metadata.components.push(name.name);
        if (/^[A-Z]/.test(name.name)) componentNames.add(name.name);
      }
      if (name.type !== "JSXIdentifier") return;
      if (name.name === "form") metadata.forms.push("form");
      if (name.name === "img") metadata.assets.push("image");
      if (/Provider$/.test(name.name)) metadata.providers.push(name.name);
      if (/^(Route|Routes)$/.test(name.name)) metadata.routes.push(name.name);
      if (/^(Page|Screen)$/.test(name.name)) metadata.pages.push(name.name);
      if (/Layout$/.test(name.name)) metadata.layouts.push(name.name);
      for (const attr of nodePath.node.attributes) {
        if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier") continue;
        if (/^on[A-Z]/.test(attr.name.name)) metadata.events.push(attr.name.name);
      }
    },
    CallExpression(nodePath) {
      const callee = nodePath.node.callee;
      if (callee.type === "MemberExpression" && callee.object.type === "Identifier") {
        if (["localStorage", "sessionStorage", "fetch", "document", "window"].includes(callee.object.name)) {
          metadata.webApis.push(callee.object.name);
        }
      }
      if (callee.type === "Identifier" && ["fetch", "alert", "confirm", "prompt"].includes(callee.name)) {
        metadata.webApis.push(callee.name);
      }
      if (callee.type === "Identifier" && /^use[A-Z]/.test(callee.name)) {
        metadata.hooks.push(callee.name);
        if (callee.name === "useState") metadata.state.push("useState");
      }
    },
  });
  metadata.components = [...new Set(metadata.components)];
  metadata.hooks = [...new Set(metadata.hooks)];
  metadata.state = [...new Set(metadata.state)];
  metadata.events = [...new Set(metadata.events)];
  metadata.forms = [...new Set(metadata.forms)];
  metadata.assets = [...new Set(metadata.assets)];
  metadata.webApis = [...new Set(metadata.webApis)];
  metadata.routes = [...new Set(metadata.routes)];
  metadata.pages = [...new Set(metadata.pages)];
  metadata.layouts = [...new Set(metadata.layouts)];
  metadata.providers = [...new Set(metadata.providers)];
  metadata.componentNames = [...componentNames];
  return metadata;
}
