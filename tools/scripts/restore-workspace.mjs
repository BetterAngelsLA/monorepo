#!/usr/bin/env node
/**
 * Undo the workspace mutation `copy-lockfile` performs for EAS Build.
 *
 *   node tools/scripts/restore-workspace.mjs [--project betterangels]
 *
 * `eas-build-pre-install.mjs` rewrites the root and app `package.json` so the
 * uploaded archive installs. Restoring the tracked files afterwards keeps that
 * shape from leaking into later steps, and the generated app-local `yarn.lock`
 * is removed for the same reason. It does not un-prune `node_modules`, so
 * anything that installs still has to run after the EAS build.
 */
import { execFileSync } from 'child_process';
import { existsSync, rmSync } from 'fs';
import { resolve } from 'path';
import minimist from 'minimist';

import {
  workspaceGeneratedFiles,
  workspaceMutations,
} from './workspace-mutation.mjs';

const argv = minimist(process.argv.slice(2));
const project = argv.project ?? 'betterangels';

if (!process.env.CI) {
  console.log('[restore-workspace] Skipping — not in CI.');
  process.exit(0);
}

const paths = workspaceMutations(project);

const git = (args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/**
 * A restore failure must be visible but must not fail the step it runs in: the
 * caller is an EXIT trap, and turning a cleanup problem into a red deploy hides
 * the real result. GitHub renders the annotation.
 */
const warn = (message) => {
  console.error(`[restore-workspace] ${message}`);
  if (process.env.CI) console.error(`::warning::${message}`);
};

// Remove untracked, ignored files the EAS prep generated. These cannot be
// restored with `git checkout`, and the step's EXIT trap is their last chance.
const removed = [];
for (const path of workspaceGeneratedFiles(project)) {
  const absolute = resolve(path);
  if (!existsSync(absolute)) continue;
  try {
    rmSync(absolute);
    removed.push(path);
  } catch (error) {
    warn(
      `could not remove ${path}, workspace may keep EAS-only files: ${error?.message ?? error}`,
    );
  }
}
if (removed.length > 0) {
  console.log(`[restore-workspace] Removed ${removed.join(', ')}.`);
}

let dirty;
try {
  dirty = new Set(
    git(['status', '--porcelain', '--', ...paths])
      .split('\n')
      .map((line) => line.slice(3).trim())
      .filter(Boolean),
  );
} catch (error) {
  warn(
    `git status failed, workspace may stay EAS-shaped: ${error?.stderr?.toString().trim() || error.message}`,
  );
  process.exit(0);
}

const changed = paths.filter((path) => dirty.has(path));
if (changed.length === 0) {
  console.log('[restore-workspace] Tracked workspace files are already clean.');
  process.exit(0);
}

try {
  git(['checkout', '--', ...changed]);
  console.log(`[restore-workspace] Restored ${changed.join(', ')}.`);
} catch (error) {
  warn(
    `could not restore ${changed.join(', ')}, workspace may stay EAS-shaped: ${error?.stderr?.toString().trim() || error.message}`,
  );
}
