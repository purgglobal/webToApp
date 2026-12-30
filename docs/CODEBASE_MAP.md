# WebsiteToApp Codebase Map

This map describes the current repository at a glance. Update it when modules, public APIs, fixtures, or generated-project behavior changes.

## Repository layout

```text
webToApp/
├── bin/
│   └── websitetoapp.js       # CLI entry point
├── docs/
│   └── CODEBASE_MAP.md       # Architecture and change map
├── src/
│   ├── index.js              # Public convert API and pipeline orchestration
│   ├── scanner.js            # Recursive source discovery and file reading
│   ├── discovery.js          # Framework, manifest, React, and HTML entry discovery
│   ├── moduleGraph.js        # Static local-import graph construction
│   ├── parser.js             # Babel, parse5, PostCSS parsing and metadata collection
│   ├── model.js              # Shared intermediate model factory
│   ├── transformer.js        # React and HTML transformation logic
│   ├── componentTransform.js # Reusable React component transformation
│   ├── styleResolver.js      # Global CSS, CSS module, and asset discovery
│   ├── routing.js            # Route declaration discovery and native routing limitations
│   ├── browserApis.js        # Browser API to native/WebView mappings
│   ├── authStorage.js        # Authentication token discovery and SecureStore migration plan
│   ├── validator.js          # Generated project structural and validation reporting
│   ├── generator.js          # Expo project and generated source emission
│   └── security.js           # Path overlap and path/symlink safety helpers
├── test/
│   ├── convert.test.js       # Conversion, isolation, security, and report tests
│   └── fixtures/
│       ├── one-page-react/   # React conversion fixture
│       └── one-page-html/    # Restricted WebView conversion fixture
├── package.json              # Public API, CLI, dependencies, and scripts
├── eslint.config.js          # ESLint flat configuration
└── README.md                 # User-facing overview and usage
```

## Runtime flow

1. `convert(inputDir, outputDir, options)` resolves and validates the input/output locations.
2. The scanner recursively reads supported source files, excluding generated, dependency, and repository directories.
3. Project discovery reads manifest metadata and identifies framework hints and entry candidates without executing source.
4. Files are cached by a content-derived key in the current `Map` implementation.
5. A static module graph resolves local React/JS imports from the discovered entry.
6. The transformer selects either the discovered React entry or HTML entry, falling back to prior single-page detection.
7. React JSX is parsed into a shared model containing components, pages, layouts, routes, providers, hooks, state, events, forms, assets, styles, imports, and web APIs.
8. Reusable React modules are transformed separately and emitted under `components/`; CSS modules receive component-local StyleSheet definitions.
9. Local image assets are copied to `assets/` and reported in generated files.
10. React Router declarations are discovered and reported; native route generation is not yet claimed.
11. Browser APIs are mapped to native, AsyncStorage, or WebView equivalents and required dependencies are added.
12. Authentication token usage is detected and SecureStore migration guidance/dependencies are reported.
13. Generated project structure, required scripts/dependencies, and visual/behavior validation expectations are reported.
9. HTML is parsed and sanitized, executable tags and event handlers are removed, CSS is embedded, and the result is intended for a restricted WebView.
10. The generator emits `App.js`, reusable component modules, an Expo package manifest, app configuration, ESLint configuration, and README.
10. Purg `formatCode` is applied to generated JavaScript/JSX only.
11. The report returns project discovery, module graph, model metadata, source/generated file details, approximations, unsupported features, secret findings, and warnings.

## Public interfaces

- Library: `convert(inputDir, outputDir, options)` from `src/index.js`
- CLI: `websitetoapp <input-dir> <output-dir> [--json]`
- Report fields: `inputDir`, `outputDir`, `sourceFiles`, `project`, `model`, `generatedFiles`, `approximations`, `unsupported`, `secrets`, and `warnings`

## Current scope

The repository currently discovers project metadata and entry candidates, while conversion still targets a selected React or HTML entry. It does not yet build a full module graph, preserve component boundaries across multiple files, map routes, or fully translate browser APIs.

## Planned evolution

Full-codebase support should be added incrementally:

1. Project and entry discovery (complete)
2. Module graph construction (complete)
3. Shared intermediate model expansion (complete)
4. Reusable component and CSS-module transformation (complete)
5. Routing and page generation (complete)
6. Asset and browser API handling (complete)
7. Authentication/storage migration (complete)
8. Generated-project and visual/behavior validation (current milestone)

## Safety boundaries

- Input and output locations must not overlap.
- Source files are never overwritten.
- Source code is parsed rather than executed.
- Conversion makes no network calls.
- Scanner traversal rejects symlinks.
- Generated HTML removes scripts and event handlers and disables JavaScript in the WebView.
- Purg formatting is applied only to generated code.

## Validation

- `npm test` runs Node test fixtures.
- `npm run lint` lints library, CLI, and tests.
- Generated Expo output should also be installed, linted, and bundled before release milestones.

