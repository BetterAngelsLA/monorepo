/**
 * Run with: node --test tools/scripts/eas-build-pre-install.test.mjs
 * (the `tools-scripts:test` target globs `tools/scripts/*.test.mjs`).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(
  new URL('./eas-build-pre-install.mjs', import.meta.url),
);
const appDir = (root) => join(root, 'apps/fixture');
const appLockfile = (root) => join(appDir(root), 'yarn.lock');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), 'eas-build-pre-install-'));

  mkdirSync(appDir(root), { recursive: true });
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      name: 'fixture-root',
      private: true,
      packageManager: 'yarn@4.2.2',
      dependencies: {
        expo: '57.0.0',
        'react-native': '0.86.3',
      },
    }),
  );
  writeFileSync(
    join(appDir(root), 'package.json'),
    JSON.stringify({
      name: 'fixture-app',
      private: true,
      dependencies: {
        expo: '*',
        'react-native': '*',
      },
    }),
  );
  writeFileSync(join(root, 'yarn.lock'), 'root-lockfile\n');

  return root;
}

function withFixture(fn) {
  const root = createFixture();
  try {
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function runHook(root, env) {
  const childEnv = { ...process.env };
  delete childEnv.CI;
  delete childEnv.EAS_BUILD;
  Object.assign(childEnv, env);

  const result = spawnSync(
    process.execPath,
    [scriptPath, root, 'apps/fixture'],
    {
      env: childEnv,
      encoding: 'utf8',
    },
  );

  assert.equal(
    result.status,
    0,
    `hook failed:\n${result.stderr || result.stdout}`,
  );
}

describe('eas-build-pre-install', () => {
  it('skips the lockfile copy for cloud EAS builds', () => {
    withFixture((root) => {
      runHook(root, { CI: 'true', EAS_BUILD: 'true' });

      assert.equal(existsSync(appLockfile(root)), false);
      assert.equal(
        readJson(join(appDir(root), 'package.json')).dependencies.expo,
        '57.0.0',
      );
      assert.deepEqual(readJson(join(root, 'package.json')).workspaces, [
        'apps/fixture',
      ]);
    });
  });

  it('treats EAS_BUILD=1 as EAS and removes a pre-existing app lockfile', () => {
    withFixture((root) => {
      writeFileSync(appLockfile(root), 'stale-lockfile\n');

      runHook(root, { CI: 'true', EAS_BUILD: '1' });

      assert.equal(existsSync(appLockfile(root)), false);
      assert.equal(
        readJson(join(appDir(root), 'package.json')).dependencies[
          'react-native'
        ],
        '0.86.3',
      );
    });
  });

  it('runs for local EAS builds without CI', () => {
    withFixture((root) => {
      runHook(root, { EAS_BUILD: '1' });

      assert.equal(existsSync(appLockfile(root)), false);
      assert.equal(
        readJson(join(appDir(root), 'package.json')).dependencies.expo,
        '57.0.0',
      );
      assert.deepEqual(readJson(join(root, 'package.json')).workspaces, [
        'apps/fixture',
      ]);
    });
  });

  it('still copies the lockfile for the CI copy-lockfile target', () => {
    withFixture((root) => {
      runHook(root, { CI: 'true' });

      assert.equal(readFileSync(appLockfile(root), 'utf8'), 'root-lockfile\n');
    });
  });

  it('stays a no-op without CI or EAS_BUILD', () => {
    withFixture((root) => {
      runHook(root, {});

      assert.equal(existsSync(appLockfile(root)), false);
      assert.equal(
        readJson(join(appDir(root), 'package.json')).dependencies.expo,
        '*',
      );
      assert.equal(readJson(join(root, 'package.json')).workspaces, undefined);
    });
  });
});
