```text
 __        __   _     _____         _     
 \ \      / /__| |__ |_   _|__     / \   _ __  _ __
  \ \ /\ / / _ \ '_ \  | |/ _ \   / _ \ | '_ \| '_ \
   \ V  V /  __/ |_) | | | (_) | / ___ \| |_) | |_) |
    \_/\_/ \___|_.__/  |_|\___/ /_/   \_\ .__/| .__/
                                         |_|   |_|
```

Convert website code into React native

## WebsiteToApp

WebsiteToApp converts a one-page HTML/CSS/JavaScript or React codebase into an Expo React Native project.

```bash
npm install
npm link
websitetoapp ./website ./converted-app
```

Library usage:

```js
import { convert } from "websitetoapp";

const report = await convert("./website", "./converted-app");
```

The conversion report lists detected project metadata and entry candidates, a static local-import module graph, shared-model metadata, generated files, approximations, unsupported features, and possible hardcoded secrets. Reachable reusable React modules are emitted separately under `components/`; global CSS and CSS modules are resolved into React Native styles, and local image assets are copied under `assets/`.

React Router route declarations are detected and included in the report, but native route generation is not yet automatic.

Detected browser APIs are included in `model.browserApiMappings`. Compatible APIs such as `fetch` remain, storage APIs add AsyncStorage dependencies, and DOM/window APIs are reported for native or restricted-WebView review.

Authentication token references are detected and reported through `model.authMigration`; generated projects include Expo SecureStore dependencies, but source token usage must be migrated manually.

Each report includes `validation` with structural checks, install/lint/bundle commands, and a manual screenshot/behavior comparison requirement.

### Pipeline

Scan -> parse -> shared intermediate model -> native transform -> Expo generation -> Purg formatting.

The converter never executes source code or formats source files. HTML is rendered in an isolated WebView with JavaScript disabled; executable HTML behavior is reported as unsupported. Input and output directories cannot overlap, symbolic links are rejected, and source files are never overwritten.

### Security and fidelity

- React elements, styles, layout, events, forms, and assets are mapped where native equivalents exist.
- Unsupported web APIs and routing behavior are reported for native review.
- Hardcoded authentication secrets are detected and should be moved to Expo SecureStore.
- External resources are not fetched during conversion.
- Generated output should be reviewed and tested against the source.

Run tests with `npm test`.
