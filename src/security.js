import path from "node:path";
import { realpath, lstat } from "node:fs/promises";

export function isInside(parent, target) {
  const relative = path.relative(parent, target);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function assertDistinctLocations(inputDir, outputDir) {
  const input = path.resolve(inputDir);
  const output = path.resolve(outputDir);
  if (isInside(input, output) || isInside(output, input)) {
    throw new Error("Input and output directories must not overlap");
  }
}

export async function assertNoSymlinkEscape(root, target) {
  const absoluteRoot = await realpath(root);
  const absoluteTarget = await realpath(target).catch(() => path.resolve(target));
  if (!isInside(absoluteRoot, absoluteTarget)) {
    throw new Error("Path traversal or symlink escape detected");
  }
}

export async function rejectSymlink(file) {
  const stats = await lstat(file);
  if (stats.isSymbolicLink()) throw new Error(`Symbolic links are not allowed: ${file}`);
}
