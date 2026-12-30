#!/usr/bin/env node
import path from "node:path";
import { convert } from "../src/index.js";

function usage() {
  console.log("Usage: websitetoapp <input-dir> <output-dir> [--json]");
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const positional = args.filter((arg) => arg !== "--json");
  if (positional.length !== 2) {
    usage();
    process.exitCode = 1;
    return;
  }
  const inputDir = path.resolve(positional[0]);
  const outputDir = path.resolve(positional[1]);
  const report = await convert(inputDir, outputDir);
  if (json) console.log(JSON.stringify(report, null, 2));
  else console.log(`Generated Expo app in ${outputDir}`);
}

main().catch((error) => {
  console.error(`WebsiteToApp: ${error.message}`);
  process.exitCode = 1;
});
