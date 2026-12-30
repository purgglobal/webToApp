import path from "node:path";
import { readFile, access } from "node:fs/promises";

const REQUIRED_FILES = ["App.js", "package.json", "app.json", "eslint.config.js"];

export async function validateGeneratedProject(outputDir) {
  const checks = [];
  for (const file of REQUIRED_FILES) {
    const absolute = path.join(outputDir, file);
    try {
      await access(absolute);
      checks.push({ name: `required:${file}`, passed: true });
    } catch {
      checks.push({ name: `required:${file}`, passed: false, message: "Required generated file is missing" });
    }
  }

  try {
    const packageJson = JSON.parse(await readFile(path.join(outputDir, "package.json"), "utf8"));
    const requiredScripts = ["start", "lint", "bundle"];
    for (const script of requiredScripts) {
      checks.push({
        name: `script:${script}`,
        passed: typeof packageJson.scripts?.[script] === "string",
      });
    }
    for (const dependency of ["expo", "react", "react-native"]) {
      checks.push({
        name: `dependency:${dependency}`,
        passed: typeof packageJson.dependencies?.[dependency] === "string",
      });
    }
  } catch (error) {
    checks.push({
      name: "package:valid-json",
      passed: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  const failed = checks.filter((check) => !check.passed);
  return {
    passed: failed.length === 0,
    checks,
    commands: {
      install: "npm install",
      lint: "npm run lint",
      bundle: "npm run bundle",
    },
    screenshotAndBehavior: {
      required: true,
      status: "manual",
      message: "Compare generated Expo output screenshots and behavior with the source before release.",
    },
  };
}
