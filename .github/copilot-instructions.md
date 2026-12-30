# Copilot Instructions

## Project purpose

WebsiteToApp is a Node.js library and CLI that converts web source code into an Expo React Native project. Preserve existing behavior and keep conversions deterministic, local, and safe.

## Development workflow

- Implement the full-codebase roadmap one milestone at a time.
- Before changing code, read the relevant modules and update [docs/CODEBASE_MAP.md](../docs/CODEBASE_MAP.md) if architecture or interfaces change.
- Keep the single-page conversion path working while adding project-aware behavior.
- Do not execute source code or make network calls from conversion logic.
- Never format or overwrite source files; format generated code only.
- Never allow input/output directory overlap or symlink escapes.
- Report approximations, unsupported features, and security findings instead of silently dropping behavior.

## Implementation standards

- Use JavaScript ES modules and Node.js 18+ APIs.
- Keep parsing, transformation, generation, security, and CLI responsibilities in their existing modules unless a new module is clearly needed.
- Prefer small, reviewable changes and focused tests.
- Add fixtures for new supported codebase patterns.
- Cache parsed files by content and process independent files in parallel.
- Preserve public `convert(inputDir, outputDir, options)` behavior unless a change is explicitly designed and tested.
- Keep CLI JSON output machine-readable and human output concise.

## Required validation

After each update:

1. Run `npm test`.
2. Run `npm run lint`.
3. For conversion or generator changes, generate a fixture project and verify it installs, lints, and bundles.
4. Confirm source fixtures remain unchanged.
5. Update tests and [docs/CODEBASE_MAP.md](../docs/CODEBASE_MAP.md) with the change.

## Commit-message rule

After every development update, provide a one-line commit message describing the changes. The commit message must be concise, specific, and suitable for `git commit -m "<message>"`.

Suggested format:

```text
<Short imperative change summary>
```

Example:

```text
Add project codebase map and Copilot development instructions
```

Do not claim validation that has not been run.
