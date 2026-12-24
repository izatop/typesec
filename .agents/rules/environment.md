# Environment modes and source maps

Choose a condition by the purpose of each feature. "Not production" is **not** a synonym for development.
Never mechanically replace all mode checks with one condition.

`getNodeEnv()` from `@typesec/runtime` reads `NODE_ENV` and accepts `production`, `development`, `stage` and `test`.
It throws a validation error for an absent, empty or unknown value; there is no default mode.

Application policy:

- **development** is interactive development. HMR, hot reload, dev-server and browser-console
  forwarding are allowed only here. Compare with `"development"`; do not test for "not production".
- **staging** is a deployed verification environment: no HMR, hot reload or automatic dev-server
  activation. Detailed errors, diagnostic library builds, unminified code and source maps are
  allowed and useful. A diagnostic build does not imply interactive development.
- **test** is a separate test execution mode, not development, and must not automatically enable
  HMR. If the parent environment already defines
  `NODE_ENV`, explicitly set `NODE_ENV=test` for tests, for example `NODE_ENV=test bun test`.
- **production** uses optimized builds, without dev-server, HMR, hot reload or debug pages.
  Source maps are forbidden in publicly delivered artifacts: no separate `.map` files, inline
  maps or public source delivery through maps. Production builds generate no maps by default.
  If error telemetry is introduced later, a separately agreed pipeline may generate maps and
  upload them privately to telemetry; these maps must never enter the public delivery.

The policy name staging does not rename the value: `NODE_ENV` accepts `stage`, not `staging`.
Renaming it or adding an alias requires a separate agreed change.

Server mode, library diagnostics, minification and source maps are separate settings. React and
Bun may have their own conditions and defaults; configure behavior explicitly wherever these
differ from application policy. Neither `NODE_ENV=stage` nor detailed React errors automatically
generates source maps. Configure map generation and delivery separately. Inspect final public
production artifacts for separate and inline maps, as well as public source delivery through maps.

Examples of condition selection (wire these decisions into the relevant feature or build settings):

```ts
import {getNodeEnv} from "@typesec/runtime";

const env = getNodeEnv();
const development = env === "development"; // Dev-server, HMR and browser-console forwarding gate.
const testBehavior = env === "test"; // Test-specific behavior only.
const detailedErrors = env !== "production"; // Diagnostics allowed outside production.
const minify = env === "production"; // Optimized production output.
const sourceMaps = env !== "production"; // Example build policy, not automatic generation.
```

The mode does not configure build output or enforce this policy by itself. Changes to runtime/API or
build configuration require separate agreement from a documentation-only task.
