/**
 * Prepare the workspace for EAS Build — resolves star (*) deps and marks the app
 * as the root Yarn workspace. When run by the `copy-lockfile` target outside
 * EAS, it also copies the root lockfile next to the app.
 *
 * EAS also runs this as the `eas-build-pre-install` package.json hook, so builds
 * started directly from a commit (for example GitHub App production builds) get
 * the same workspace configuration. Inside EAS (`EAS_BUILD=true`), the
 * app-level lockfile copy is skipped: the root lockfile is already uploaded, and
 * leaving another yarn.lock in apps/betterangels makes Expo prebuild treat the
 * app as workspace `.` and fail with a workspace/lockfile mismatch.
 *
 * Nx 24's `@nx/expo` migration generates its own `eas-build-pre-install.mjs` for
 * workspaces without package-manager workspaces. This repo keeps this
 * workspace-based script (also used by `copy-lockfile`) so its EAS build and
 * fingerprint workflow stays consistent.
 *
 * No-op outside CI — `sync-deps` handles local resolution.
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { resolveStarDeps } from './fill-star-deps.mjs';
import { workspaceMutations } from './workspace-mutation.mjs';

if (!process.env.CI) {
  console.log('[eas-build-pre-install] Skipping — not in CI.');
  process.exit(0);
}

const [workspaceRoot, projectRoot] = process.argv.slice(2);
const appDir = resolve(workspaceRoot, projectRoot);
// Same tracked-file list `restore-workspace.mjs` undoes.
const [rootPkgPath, appPkgPath] = workspaceMutations(
  projectRoot.replace(/^apps\//, ''),
).map((path) => join(workspaceRoot, path));
const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf-8'));

// Resolve * deps using the canonical implementation (shared with expo-doctor).
// EAS Build already uploads the workspace lockfile at the root; copying it into
// the app directory makes Expo prebuild treat the app as workspace `.`.
const { unresolved } = resolveStarDeps(workspaceRoot, appDir, {
  copyLockfile: process.env.EAS_BUILD !== 'true',
});

if (unresolved.length > 0) {
  console.error(
    `[eas-build-pre-install] ERROR: ${unresolved.length} star dep(s) could not be resolved: ${unresolved.join(', ')}`,
  );
  console.error(
    'Add them to root package.json dependencies or devDependencies.',
  );
  process.exit(1);
}

// EAS-specific extras: copy packageManager and resolutions so EAS Build
// uses the same package manager version and dependency resolution as local
const appPkg = JSON.parse(readFileSync(appPkgPath, 'utf-8'));

if (rootPkg.packageManager) appPkg.packageManager = rootPkg.packageManager;
if (rootPkg.overrides) appPkg.overrides = rootPkg.overrides;
else if (rootPkg.resolutions) appPkg.resolutions = rootPkg.resolutions;

writeFileSync(appPkgPath, JSON.stringify(appPkg, null, 2) + '\n');

// Tell EAS this is a Yarn workspace so it runs install from root
rootPkg.workspaces = [projectRoot];
writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + '\n');

console.log('[eas-build-pre-install] Star deps resolved + EAS config applied.');
