import traverseModule from "@babel/traverse";
import * as t from "@babel/types";
import path from "node:path";
import { parseJavaScript } from "./parser.js";
import { resolveStyles } from "./styleResolver.js";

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

export function transformComponentFile(file, files = []) {
  const ast = parseJavaScript(file.contents, file.relative).ast;
  const nativeImports = new Set(["StyleSheet"]);
  const cssImport = ast.program.body.find((node) => node.type === "ImportDeclaration"
    && /\.module\.css$/i.test(node.source.value));
  const styleImport = cssImport?.source.value;
  const resolvedStyleImport = styleImport
    ? path.posix.normalize(path.posix.join(path.posix.dirname(file.relative), styleImport))
    : null;
  const styles = resolveStyles(files).modules[resolvedStyleImport] ?? {};
  ast.program.body = ast.program.body.filter((node) => !(node.type === "ImportDeclaration"
    && node.source.value.endsWith(".css")));

  traverse(ast, {
    JSXOpeningElement(nodePath) {
      const nameNode = nodePath.node.name;
      if (nameNode.type !== "JSXIdentifier") return;
      const nativeName = ELEMENT_MAP[nameNode.name];
      if (!nativeName) return;
      nameNode.name = nativeName;
      nativeImports.add(nativeName);
      for (const attr of nodePath.node.attributes) {
        if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier") continue;
        if (attr.name.name === "onClick") attr.name.name = "onPress";
        else if (attr.name.name === "onChange") attr.name.name = "onChangeText";
        else if (attr.name.name === "htmlFor") attr.name.name = "accessibilityLabel";
        else if (attr.name.name === "className") {
          attr.name.name = "style";
          if (attr.value?.type === "StringLiteral") {
            attr.value = t.jsxExpressionContainer(t.memberExpression(
              t.identifier("styles"),
              t.identifier(attr.value.value),
            ));
          } else if (attr.value?.type === "JSXExpressionContainer"
            && attr.value.expression.type === "MemberExpression") {
            attr.value = t.jsxExpressionContainer(attr.value.expression);
          }
        }
      }
    },
    JSXClosingElement(nodePath) {
      if (nodePath.node.name.type !== "JSXIdentifier") return;
      const nativeName = ELEMENT_MAP[nodePath.node.name.name];
      if (nativeName) nodePath.node.name.name = nativeName;
    },
  });

  const reactNativeImport = ast.program.body.find((node) => node.type === "ImportDeclaration"
    && node.source.value === "react-native");
  const specifiers = [...nativeImports].map((name) => t.importSpecifier(t.identifier(name), t.identifier(name)));
  if (reactNativeImport) reactNativeImport.specifiers = specifiers;
  else ast.program.body.unshift(t.importDeclaration(specifiers, t.stringLiteral("react-native")));

  const reactImport = ast.program.body.find((node) => node.type === "ImportDeclaration"
    && node.source.value === "react");
  if (!reactImport) {
    ast.program.body.unshift(t.importDeclaration([t.importDefaultSpecifier(t.identifier("React"))], t.stringLiteral("react")));
  }
  ast.program.body.push(createStyleDeclaration(styles));
  return { ast, nativeImports: [...nativeImports], styleImport };
}

function createStyleDeclaration(styles) {
  return t.variableDeclaration("const", [t.variableDeclarator(
    t.identifier("styles"),
    t.callExpression(t.memberExpression(t.identifier("StyleSheet"), t.identifier("create")), [
      t.objectExpression(Object.entries(styles).map(([name, declarations]) => t.objectProperty(
        t.identifier(name),
        t.objectExpression(Object.entries(declarations).map(([key, value]) => t.objectProperty(
          t.identifier(key),
          typeof value === "number" ? t.numericLiteral(value) : t.stringLiteral(String(value)),
        ))),
      ))),
    ]),
  )]);
}
