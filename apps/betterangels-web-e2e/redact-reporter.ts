import type { Dirent } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  credentials,
  hasE2eUserCredentials,
} from './lib/framework/auth/session';

const REDACTED = Buffer.from('[redacted]');

interface RedactReporterOptions {
  /** The suite's artifact directory (its `test-output/` and report sibling). */
  artifactDir: string;
}

/** Replace every occurrence of any secret without decoding the file. */
function redactSecrets(input: Buffer, secrets: readonly Buffer[]): Buffer {
  let result = input;
  for (const secret of secrets) {
    if (result.indexOf(secret) === -1) continue;

    const parts: Buffer[] = [];
    let start = 0;
    let index = result.indexOf(secret);
    while (index !== -1) {
      parts.push(result.subarray(start, index), REDACTED);
      start = index + secret.length;
      index = result.indexOf(secret, start);
    }
    parts.push(result.subarray(start));
    result = Buffer.concat(parts);
  }
  return result;
}

async function redactDirectory(
  directory: string,
  secrets: readonly Buffer[],
): Promise<void> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }

  await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await redactDirectory(path, secrets);
        return;
      }
      if (!entry.isFile()) return;

      const original = await readFile(path);
      const redacted = redactSecrets(original, secrets);
      if (redacted !== original) await writeFile(path, redacted);
    }),
  );
}

/**
 * Runs after the HTML and JSON reporters: CI uploads the whole
 * `dist/.playwright/apps` directory, and Playwright's failure output includes
 * the account's credentials (`error-context.md`'s ARIA snapshot captures typed
 * input values, and action call logs record `fill("<value>")`). The HTML
 * report copies those attachments into its own `data/` and inlines its own
 * results, so redact the finished artifacts.
 */
export default class RedactCredentialsReporter {
  private readonly _artifactDir: string;

  constructor(options: RedactReporterOptions) {
    this._artifactDir = options.artifactDir;
  }

  async onEnd(): Promise<void> {
    if (!process.env['CI'] || !hasE2eUserCredentials) return;

    const secrets = [credentials.email, credentials.password].map((value) =>
      Buffer.from(value),
    );
    await redactDirectory(this._artifactDir, secrets);
  }
}
