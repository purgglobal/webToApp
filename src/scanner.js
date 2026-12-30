import path from "node:path";
import { readdir, readFile } from "node:fs/promises";

const SOURCE_EXTENSIONS = new Set([".html", ".htm", ".js", ".jsx", ".css", ".ts", ".tsx", ".json"]);
const ASSET_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif"]);
const IGNORED = new Set(["node_modules", ".git", "dist", "build", "coverage", ".expo"]);

export async function scan(inputDir) {
  const files = [];

  async function walk(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    await Promise.all(entries.map(async (entry) => {
      if (IGNORED.has(entry.name)) return;
      const absolute = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Symbolic links are not allowed: ${absolute}`);
      if (entry.isDirectory()) return walk(absolute);
      if (entry.isFile() && (SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
        || ASSET_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))) {
        files.push({ absolute, relative: path.relative(inputDir, absolute).split(path.sep).join("/") });
      }
    }));
  }

  await walk(inputDir);
  files.sort((a, b) => a.relative.localeCompare(b.relative));
  return Promise.all(files.map(async (file) => ({
    ...file,
    contents: ASSET_EXTENSIONS.has(path.extname(file.absolute).toLowerCase())
      ? null
      : await readFile(file.absolute, "utf8"),
  })));
}
