import path from "node:path";
import postcss from "postcss";

const ASSET_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif"]);
const VALUE_PATTERN = /^(-?\d+(?:\.\d+)?)px$/;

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

export function resolveStyles(files) {
  const globalStyles = {};
  const modules = {};
  const assets = [];

  for (const file of files) {
    if (!/\.css$/i.test(file.relative)) continue;
    const root = postcss.parse(file.contents);
    const styles = {};
    root.walkRules((rule) => {
      const match = rule.selector.trim().match(/^\.([A-Za-z_][\w-]*)$/);
      if (match) styles[match[1]] = parseStyleDeclaration(rule);
    });
    if (/\.module\.css$/i.test(file.relative)) {
      modules[file.relative] = styles;
    } else {
      Object.assign(globalStyles, styles);
    }
  }

  for (const file of files) {
    if (ASSET_EXTENSIONS.has(path.extname(file.relative).toLowerCase())) {
      assets.push({ relative: file.relative, absolute: file.absolute });
    }
  }

  return { globalStyles, modules, assets };
}
