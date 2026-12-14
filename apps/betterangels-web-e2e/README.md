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
yarn playwright test -c apps/betterangels-web-e2e apps/betterangels-web-e2e/tests/anonymous/sign-in/form.spec.ts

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
- Four projects, split by what each may do with the session: `setup` and
  `chromium-authenticated` (declared only when credentials exist), plus
  `chromium-session` and `chromium-anonymous`. Firefox/WebKit binaries are not
  provisioned in the image.

## Scope

One directory per auth rule, and one project per directory:

- `tests/anonymous/` — no session: the landing screen and the sign-in form's
  enable/disable logic. Nothing is submitted.
- `tests/session/` — creates and spends its own session: sign in → sign out →
  a protected route still bounces to `/auth`.
- `tests/authorized/` — starts from the session `setup` saved and never mutates
  auth: the clients empty state, the nav menu.
- `tests/setup/` — signs in once and writes `playwright/.auth/user.json`.

Locators come from the app's own `testID`s. React Native Web renders `testID`
as `data-testid` (verified in the installed `react-native-web`), so
`page.getByTestId('clients-screen')` matches the same ID the Maestro flows use.
Prefer the app's IDs over text; text on this app is mobile copy that changes.

## Signed-in specs

`setup` signs in once and saves the session to `playwright/.auth/user.json`;
`chromium-authenticated` starts every test from it, and `chromium-session`
creates its own. Locally, copy the sample and fill in the account:

```bash
cp apps/betterangels-web-e2e/.env.local.sample apps/betterangels-web-e2e/.env.local
```

`E2E_USER_CASEWORKER_EMAIL` / `E2E_USER_CASEWORKER_PASSWORD` are what it holds.

The account needs a first and last name, accepted terms/privacy policy, and
outreach authorization in an organization; missing the first two opens a consent
sheet, missing the last lands on `/welcome`.

Without those values nothing authenticates: `setup` and `chromium-authenticated`
are not declared at all, so `tests/authorized/` does not run (rather than
reporting skips), while `tests/session/` reports one skip. CI supplies them from
`secrets.MAESTRO_BA_USER_*`.

`E2E_WORKERS` overrides the worker count, which otherwise defaults to 1 against
the local dev server (Metro compiles route chunks on first navigation) and 4
against a deployed preview.

## CI

Joins CI without workflow edits: the project carries the `ci-e2e` tag and names
`betterangels` in `implicitDependencies`, so
[`tools/shared/e2e-projects.mjs`](../../tools/shared/e2e-projects.mjs) runs it
only when that app was deployed in the same run. Both pipelines already run
every `ci-e2e` project.

The `e2e` target is deliberately uncached (`cache: false` in `nx.json`): results
are not reproducible across runs because they depend on the credentials and the
per-run deployed URL. Re-enabling caching requires `BASE_URL`,
`PREVIEW_DEPLOYED_APPS`, `E2E_WORKERS`, and both `E2E_USER_CASEWORKER_*`
variables as Nx inputs.
