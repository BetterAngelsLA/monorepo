# betterangels-web-e2e

Playwright end-to-end tests for the **web build** of `apps/betterangels` (the
Expo app exported with `expo export --platform web`). The native suite stays in
`apps/betterangels/.maestro/` and is not replaced by this project.

## Running locally

**Prerequisites** (dev container): Chromium's system libraries and the browser
binaries ship with the image (see the Playwright block in
`tools/monorepo-image/Dockerfile`). On a host checkout, run `yarn install` and
`yarn playwright install chromium`.

```bash
# All specs — starts the Expo web dev server (http://localhost:8081/) for the run
yarn nx run betterangels-web-e2e:e2e
# or
yarn ba:e2e:web

# A single spec file
yarn playwright test -c apps/betterangels-web-e2e apps/betterangels-web-e2e/tests/auth/signIn.spec.ts

# List discovered tests without running them
yarn playwright test -c apps/betterangels-web-e2e --list

# Against a deployed environment (full URL, trailing slash normalized)
BASE_URL=https://outreach.dev.betterangels.la/branches/<branch>/ \
  yarn nx run betterangels-web-e2e:e2e
```

Notes:

- Runs are headless: `--ui` needs a display, and `--headed` only works under
  `xvfb-run` (`xvfb` is in the image).
- Debugging: `yarn nx run betterangels-web-e2e:e2e -- --trace on`. The report
  lands in `dist/.playwright/apps/betterangels-web-e2e/playwright-report/`.

## How it works

- Config: [`playwright.config.ts`](./playwright.config.ts).
- The local target is the inferred `betterangels:serve` target
  (`expo start --web`, port 8081) — **not** `start`, which is the native dev
  server. The run starts it via `webServer` and reuses one already listening.
  It passes `--clear`, so the first navigation compiles the bundle from a cold
  Metro cache; hence the raised `webServer`/navigation timeouts.
- `BASE_URL` targets a deployed environment; otherwise
  [`tools/shared/e2e-base-url.mjs`](../../tools/shared/e2e-base-url.mjs) picks
  the branch preview when this run deployed `betterangels` (its `SITE_URL` is
  in `apps/betterangels/.env.deploy.preview`), else the local server.
- Specs navigate with paths **relative to the base URL** (`page.goto('')`,
  `page.goto('sign-in')`) so the same specs work under any base path, including
  deployed previews served from `/branches/<branch>/`.
- Only a `chromium` project is configured. Firefox/WebKit binaries are not
  provisioned in the image.

## Scope

Anonymous, client-side flows so far:

- `tests/auth/signIn.spec.ts` — the unauthenticated redirect, the landing
  screen, and the sign-in form's enable/disable logic. Nothing is submitted, so
  no credentials are needed and no data is written.

Locators come from the app's own `testID`s. React Native Web renders `testID`
as `data-testid` (verified in the installed `react-native-web`), so
`page.getByTestId('clients-screen')` matches the same ID the Maestro flows use.
Prefer the app's IDs over text; text on this app is mobile copy that changes.

Authenticated flows need a Playwright setup project that signs in once and
stores `storageState` (`admin@example.com` / `password` works against the dev
API). Until that exists, keep this suite to anonymous flows.

## CI

Joins CI without workflow edits: the project carries the `ci-e2e` tag and names
`betterangels` in `implicitDependencies`, so
[`tools/shared/e2e-projects.mjs`](../../tools/shared/e2e-projects.mjs) runs it
only when that app was deployed in the same run. Both pipelines already run
every `ci-e2e` project.
