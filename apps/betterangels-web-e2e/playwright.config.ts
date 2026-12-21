import { resolve } from 'path';

import { nxE2EPreset } from '@nx/playwright/preset';
import { defineConfig, devices } from '@playwright/test';

import { e2eBaseUrl } from '../../tools/shared/e2e-base-url.mjs';
import {
  AUTH_STATE_PATH,
  hasE2eUserCredentials,
} from './lib/framework/auth/session';

/** The port is the Expo dev server's default (`expo start --web`). */
const LOCAL_DEV_SERVER_URL = 'http://localhost:8081/';

/**
 * An explicit `BASE_URL` wins, else the preview this run deployed, else the
 * local dev server. Both URLs end with `/` so specs can navigate relatively.
 */
const previewBaseURL = e2eBaseUrl('betterangels');
const baseURL = previewBaseURL ?? LOCAL_DEV_SERVER_URL;

/**
 * `serve` is the inferred Expo web dev server (`expo start --web`), not `start`
 * (`expo start`, the native dev server). `nx run <project>:<target>` is the form
 * @nx/playwright recognises: it makes the e2e target depend on that target and
 * wait for it to be ready, and Nx starts the server in the same environment as
 * the browser, so `localhost` holds either way.
 *
 * The timeout is well above Playwright's 60s default: Metro compiles the web
 * bundle on first request, and `serve` passes `--clear`, so the cache starts cold.
 */
const webServer = previewBaseURL
  ? undefined
  : {
      command: 'npx nx run betterangels:serve',
      url: LOCAL_DEV_SERVER_URL,
      cwd: resolve(__dirname, '../..'),
      reuseExistingServer: true,
      timeout: 180_000,
    };

/** `E2E_WORKERS=4` for machines that can afford more than the defaults below. */
const workersOverride =
  Number.parseInt(process.env['E2E_WORKERS'] ?? '', 10) || undefined;

/** The preset owns the output paths and the `html` reporter. */
const preset = nxE2EPreset(__filename, {
  testDir: './tests',
  openHtmlReport: process.env['CI'] ? 'never' : 'on-failure',
  generateBlobReports: false,
});

export default defineConfig({
  ...preset,
  /*
   * Declared here, never on the command line: `--reporter` replaces this list
   * instead of adding to it. Config-declared files also land inside the outputs
   * @nx/playwright infers, so the CI artifact carries them.
   */
  reporter: [
    /*
     * First, so it redacts results before the list, HTML and JSON reporters
     * serialize them. Failure output includes the account's credentials:
     * `error-context.md`'s ARIA snapshot captures input values, and call logs
     * record `fill("<value>")`. The whole `dist/.playwright/apps` directory is
     * uploaded as a public-repo artifact; the reporter also sweeps it onEnd.
     */
    [
      resolve(__dirname, 'redact-reporter.ts'),
      { artifactDir: resolve(__dirname, preset.outputDir, '..') },
    ],
    ['list'],
    ...preset.reporter,
    [
      'json',
      { outputFile: resolve(__dirname, preset.outputDir, 'e2e-report.json') },
    ],
  ],
  /* Only `*.spec.ts` in `tests/` runs; the default also collects `*.test.ts`. */
  testMatch: '**/*.spec.ts',
  /* One retry in CI so `on-first-retry` has a trace to record; none locally. */
  retries: process.env['CI'] ? 1 : 0,
  /*
   * Default one against the local dev server: lazy route chunks compile in
   * Metro on first navigation, which starves the other workers into timeouts.
   * A deployed preview serves prebuilt static chunks, so it parallelises — that
   * is the CI path, where wall time is what matters.
   */
  workers: workersOverride ?? (webServer ? 1 : 4),
  /* Start the local dev server unless a preview (or BASE_URL) is the target. */
  ...(webServer ? { webServer } : {}),
  use: {
    baseURL,
    trace: 'on-first-retry',
    /* Metro has to compile the web bundle before the first HTML response. */
    navigationTimeout: 120_000,
  },
  expect: {
    /* First paint of a cold Metro build exceeds the 5s default. */
    timeout: 15_000,
  },
  projects: [
    /*
     * One profile per directory, so what a spec may do with the session is
     * visible in its path:
     *
     *   - `authorized/` only consumes the session the `setup` project saves
     *     once per run, and never mutates auth
     *   - `session/` creates its own session (sign in → sign out); it gets no
     *     seed, so signing out can never spend the shared one
     *   - `anonymous/` never has a session at all
     *
     * The signed-in profile exists only when the account's credentials are set
     * (CI secrets, or `.env.local` via Nx): a `dependencies` edge to a setup
     * test that cannot run fails the whole project. `chromium-session` has no
     * such edge, so it is always declared, and its specs skip without
     * credentials.
     */
    ...(hasE2eUserCredentials
      ? [
          {
            name: 'setup',
            testMatch: '**/auth.setup.ts',
            // Trace records the value typed into the password field, and the
            // report is uploaded as a CI artifact. Keep it off here.
            use: { ...devices['Desktop Chrome'], trace: 'off' as const },
          },
          {
            name: 'chromium-authenticated',
            testMatch: '**/authorized/**/*.spec.ts',
            use: {
              ...devices['Desktop Chrome'],
              storageState: AUTH_STATE_PATH,
            },
            dependencies: ['setup'],
          },
        ]
      : []),
    {
      name: 'chromium-session',
      testMatch: '**/session/**/*.spec.ts',
      // Signs in with the real account too — same credential-in-trace risk.
      use: { ...devices['Desktop Chrome'], trace: 'off' as const },
    },
    {
      name: 'chromium-anonymous',
      testMatch: '**/anonymous/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
