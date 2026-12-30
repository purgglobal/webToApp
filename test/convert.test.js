import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { convert } from "../src/index.js";
import { buildModuleGraph } from "../src/moduleGraph.js";

test("converts a one-page React fixture into an Expo project", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    const report = await convert(
      path.resolve("test/fixtures/one-page-react"),
      output,
    );
    const app = await readFile(path.join(output, "App.js"), "utf8");
    const packageJson = JSON.parse(await readFile(path.join(output, "package.json"), "utf8"));
    assert.match(app, /react-native/);
    assert.match(app, /StyleSheet/);
    assert.match(app, /<View/);
    assert.match(app, /<Text/);
    assert.match(app, /<Pressable/);
    assert.equal(packageJson.dependencies.expo, "~54.0.0");
    assert.equal(report.approximations.length, 0);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("rejects overlapping input and output directories", async () => {
  await assert.rejects(
    () => convert(
      path.resolve("test/fixtures/one-page-react"),
      path.resolve("test/fixtures/one-page-react/output"),
    ),
    /must not overlap/,
  );
});

test("does not modify the source fixture", async () => {
  const source = path.resolve("test/fixtures/one-page-react/App.jsx");
  const before = await readFile(source, "utf8");
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await convert(path.dirname(source), output);
    assert.equal(await readFile(source, "utf8"), before);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("converts HTML through an isolated WebView and removes executable code", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    const report = await convert(
      path.resolve("test/fixtures/one-page-html"),
      output,
    );
    const app = await readFile(path.join(output, "App.js"), "utf8");
    assert.match(app, /react-native-webview/);
    assert.match(app, /javaScriptEnabled={false}/);
    assert.doesNotMatch(app, /alert\("unsafe"\)/);
    assert.match(app, /Hello/);
    assert.equal(report.unsupported.length, 1);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("reports hardcoded secrets without rewriting the source", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    const source = path.join(input, "App.jsx");
    await import("node:fs/promises").then(({ writeFile }) => writeFile(source, `
      const authToken = "secret-value";
      export default function App() { return <div>Secure</div>; }
    `));
    const report = await convert(input, output);
    assert.equal(report.secrets.length, 1);
    assert.match(report.warnings[0], /SecureStore/);
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("discovers framework and entry files for a React codebase", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await mkdir(path.join(input, "src"), { recursive: true });
    await writeFile(path.join(input, "package.json"), JSON.stringify({
      name: "sample",
      dependencies: { react: "^19.0.0", vite: "^7.0.0" },
    }));
    await writeFile(path.join(input, "src", "main.jsx"), `
      export default function App() { return <main>Discovered</main>; }
    `);
    const report = await convert(input, output);
    assert.equal(report.project.framework, "vite");
    assert.equal(report.project.reactEntry, "src/main.jsx");
    assert.equal(report.project.reactEntries[0], "src/main.jsx");
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("builds a static module graph for local React imports", () => {
  const files = [
    {
      relative: "src/main.jsx",
      contents: 'import Card from "./components/Card"; export default function App() { return <Card />; }',
    },
    {
      relative: "src/components/Card.jsx",
      contents: "export default function Card() { return <section />; }",
    },
  ];
  const graph = buildModuleGraph(files, "src/main.jsx");
  assert.deepEqual(graph.edges, [{
    from: "src/main.jsx",
    to: "src/components/Card.jsx",
    specifier: "./components/Card",
  }]);
  assert.equal(graph.nodes.length, 2);
});

test("does not parse CSS imports as JavaScript in the module graph", () => {
  const files = [
    { relative: "src/main.jsx", contents: 'import "./styles.css";' },
    { relative: "src/styles.css", contents: ".page { padding: 12px; }" },
  ];
  const graph = buildModuleGraph(files, "src/main.jsx");
  const cssNode = graph.nodes.find((node) => node.file === "src/styles.css");
  assert.deepEqual(cssNode.errors, []);
});

test("expands the shared model with React structure metadata", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await writeFile(path.join(input, "App.jsx"), `
      import React, { useState } from "react";
      export default function App() {
        const [count, setCount] = useState(0);
        return <AppProvider><form onSubmit={() => setCount(count + 1)}><img src="logo.png" /></form></AppProvider>;
      }
    `);
    const report = await convert(input, output);
    assert.equal(report.model.providers.includes("AppProvider"), true);
    assert.equal(report.model.hooks.includes("useState"), true);
    assert.equal(report.model.state.includes("useState"), true);
    assert.equal(report.model.events.includes("onSubmit"), true);
    assert.equal(report.model.forms.includes("form"), true);
    assert.equal(report.model.assets.includes("image"), true);
    assert.deepEqual(report.project.moduleGraph.nodes[0].imports, [{
      specifier: "react",
      resolved: null,
      external: true,
    }]);
  } finally {
    await rm(input, { recursive: true, force: true });
  }
});

test("emits reachable reusable React modules as separate generated components", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await mkdir(path.join(input, "src"), { recursive: true });
    await writeFile(path.join(input, "src", "main.jsx"), `
      import Card from "./Card";
      export default function App() { return <Card />; }
    `);
    await writeFile(path.join(input, "src", "Card.jsx"), `
      export default function Card() { return <section><span>Card</span></section>; }
    `);
    const report = await convert(input, output);
    const card = await readFile(path.join(output, "components", "Card.jsx"), "utf8");
    assert.match(card, /react-native/);
    assert.match(card, /<View/);
    assert.match(card, /<Text/);
    assert.equal(report.generatedFiles.includes("components/Card.jsx"), true);
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("resolves CSS modules and copies local image assets", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await mkdir(path.join(input, "src"), { recursive: true });
    await writeFile(path.join(input, "src", "main.jsx"), `
      import Card from "./Card";
      export default function App() { return <Card />; }
    `);
    await writeFile(path.join(input, "src", "Card.jsx"), `
      import styles from "./Card.module.css";
      export default function Card() { return <section className={styles.card}><img src="./logo.png" /></section>; }
    `);
    await writeFile(path.join(input, "src", "Card.module.css"), ".card { padding: 12px; }");
    await writeFile(path.join(input, "src", "logo.png"), Buffer.from([137, 80, 78, 71]));
    const report = await convert(input, output);
    const card = await readFile(path.join(output, "components", "Card.jsx"), "utf8");
    assert.match(card, /StyleSheet\.create/);
    assert.match(card, /padding:\s*12/);
    assert.deepEqual(
      await readFile(path.join(output, "assets", "src", "logo.png")),
      Buffer.from([137, 80, 78, 71]),
    );
    assert.equal(report.generatedFiles.includes("assets/src/logo.png"), true);
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("discovers route declarations and reports native routing limitations", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await writeFile(path.join(input, "App.jsx"), `
      import { Routes, Route } from "react-router-dom";
      export default function App() {
        return <Routes><Route path="/about" element={<About />} /></Routes>;
      }
      function About() { return <main>About</main>; }
    `);
    const report = await convert(input, output);
    assert.equal(report.model.routes.some((route) => route.path === "/about"), true);
    assert.equal(report.approximations.some((message) => message.includes("Expo Router")), true);
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("maps detected browser APIs and adds required storage dependencies", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await writeFile(path.join(input, "App.jsx"), `
      export default function App() {
        localStorage.setItem("theme", "dark");
        return <main>Browser API</main>;
      }
    `);
    const report = await convert(input, output);
    const packageJson = JSON.parse(await readFile(path.join(output, "package.json"), "utf8"));
    assert.equal(report.model.browserApiMappings.some((item) => item.api === "localStorage"), true);
    assert.equal(packageJson.dependencies["@react-native-async-storage/async-storage"], "~2.2.0");
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("detects authentication tokens and adds SecureStore guidance/dependency", async () => {
  const input = await mkdtemp(path.join(tmpdir(), "webtoapp-input-"));
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    await writeFile(path.join(input, "App.jsx"), `
      const authToken = "hardcoded";
      export default function App() { return <main>{authToken}</main>; }
    `);
    const report = await convert(input, output);
    const packageJson = JSON.parse(await readFile(path.join(output, "package.json"), "utf8"));
    assert.equal(report.model.authStorage.length, 1);
    assert.equal(report.model.authMigration[0].target, "expo-secure-store");
    assert.equal(packageJson.dependencies["expo-secure-store"], "~15.0.0");
  } finally {
    await rm(input, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
});

test("reports generated project validation and manual visual checks", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "webtoapp-output-"));
  try {
    const report = await convert(
      path.resolve("test/fixtures/one-page-react"),
      output,
    );
    assert.equal(report.validation.passed, true);
    assert.equal(report.validation.commands.bundle, "npm run bundle");
    assert.equal(report.validation.screenshotAndBehavior.status, "manual");
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
