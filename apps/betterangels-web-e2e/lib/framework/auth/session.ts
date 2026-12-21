import { resolve } from 'node:path';

/**
 * Where the `setup` project saves the signed-in session that
 * `chromium-authenticated` starts every test from.
 *
 * Deliberately outside `dist/.playwright/`: CI uploads that directory as the PR
 * artifact, and this file is a live session.
 */
export const AUTH_STATE_PATH = resolve(
  __dirname,
  '../../../playwright/.auth/user.json',
);

/**
 * The account behind the session. Scoped to the account's role, not to an app:
 * the names are environment-agnostic, but the account must exist in whichever
 * environment is under test and hold that role there. CI temporarily maps
 * `MAESTRO_BA_USER_*` to these (`.github/workflows/preview.yml`,
 * `default.yml`) because the Maestro flows read their variables from the device
 * harness, not this runner.
 *
 * `''` when unset, so `hasE2eUserCredentials` is the one check callers
 * make.
 */
export const credentials = {
  email: process.env['E2E_USER_CASEWORKER_EMAIL'] ?? '',
  password: process.env['E2E_USER_CASEWORKER_PASSWORD'] ?? '',
};

/** False on fork PRs and on a local run without `.env.local`. */
export const hasE2eUserCredentials = Boolean(
  credentials.email && credentials.password,
);
