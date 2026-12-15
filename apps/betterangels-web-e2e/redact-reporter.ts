import type { Dirent } from 'node:fs';
import { readFileSync, writeFileSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type {
  Reporter,
  TestCase,
  TestError,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';

import {
  credentials,
  hasE2eUserCredentials,
} from './lib/framework/auth/session';

const REDACTED_TEXT = '[redacted]';
const REDACTED = Buffer.from(REDACTED_TEXT);

interface RedactReporterOptions {
  /** The suite's artifact directory (its `test-output/` and report sibling). */
  artifactDir: string;
}

interface RedactableAttachment {
  path?: string;
  body?: Buffer;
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

function redactText(input: string, secrets: readonly string[]): string {
  let result = input;
  for (const secret of secrets) {
    if (result.includes(secret)) {
      result = result.split(secret).join(REDACTED_TEXT);
    }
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

function redactFile(path: string, secrets: readonly Buffer[]): void {
  try {
    const original = readFileSync(path);
    const redacted = redactSecrets(original, secrets);
    if (redacted !== original) writeFileSync(path, redacted);
  } catch {
    // Missing or unreadable attachments have nothing to redact.
  }
}

/**
 * Runs before the list, HTML and JSON reporters so they serialize redacted
 * results, then sweeps the artifact directory once more in `onEnd`.
 *
 * CI uploads the whole `dist/.playwright/apps` directory of a public repo, and
 * Playwright failure output includes the account's credentials:
 * `error-context.md`'s ARIA snapshot captures typed input values, action titles
 * record `Fill "<value>"`, and call logs record `fill("<value>")`. Mutating the
 * result here — before reporters serialize — covers the JSON report and the
 * base64-encoded report data inlined in `playwright-report/index.html`, where
 * a raw byte sweep cannot match. The `onEnd` sweep is a final pass over the
 * raw attachments copied into `test-output/` and `playwright-report/data/`.
 */
export default class RedactCredentialsReporter implements Reporter {
  private readonly _artifactDir: string;
  private readonly _enabled: boolean;
  private readonly _secretStrings: readonly string[];
  private readonly _secretBuffers: readonly Buffer[];

  constructor(options: RedactReporterOptions) {
    this._artifactDir = options.artifactDir;
    this._enabled = Boolean(process.env['CI'] && hasE2eUserCredentials);
    this._secretStrings = this._enabled
      ? [credentials.email, credentials.password].filter(Boolean)
      : [];
    this._secretBuffers = this._secretStrings.map((value) =>
      Buffer.from(value),
    );
  }

  onTestEnd(_test: TestCase, result: TestResult): void {
    if (!this._enabled) return;

    const seen = new Set<unknown>();
    for (const error of result.errors) this._redactError(error, seen);
    this._redactError(result.error, seen);
    for (const step of result.steps) this._redactStep(step, seen);
    for (const attachment of result.attachments) {
      this._redactAttachment(attachment, seen);
    }
    this._redactStream(result.stdout);
    this._redactStream(result.stderr);
  }

  async onEnd(): Promise<void> {
    if (!this._enabled) return;
    await redactDirectory(this._artifactDir, this._secretBuffers);
  }

  private _redactError(error: TestError | undefined, seen: Set<unknown>): void {
    if (!error || seen.has(error)) return;
    seen.add(error);

    if (error.message !== undefined) {
      error.message = redactText(error.message, this._secretStrings);
    }
    if (error.stack !== undefined) {
      error.stack = redactText(error.stack, this._secretStrings);
    }
    if (error.value !== undefined) {
      error.value = redactText(error.value, this._secretStrings);
    }
    if (error.snippet !== undefined) {
      error.snippet = redactText(error.snippet, this._secretStrings);
    }

    const errorWithContext = error as TestError & {
      errorContext?: string;
    };
    if (errorWithContext.errorContext !== undefined) {
      errorWithContext.errorContext = redactText(
        errorWithContext.errorContext,
        this._secretStrings,
      );
    }

    this._redactError(error.cause, seen);
  }

  private _redactStep(step: TestStep, seen: Set<unknown>): void {
    if (seen.has(step)) return;
    seen.add(step);

    step.title = redactText(step.title, this._secretStrings);
    this._redactError(step.error, seen);
    for (const attachment of step.attachments) {
      this._redactAttachment(attachment, seen);
    }
    for (const child of step.steps) this._redactStep(child, seen);
  }

  private _redactAttachment(
    attachment: RedactableAttachment,
    seen: Set<unknown>,
  ): void {
    if (seen.has(attachment)) return;
    seen.add(attachment);

    if (attachment.body !== undefined) {
      attachment.body = redactSecrets(attachment.body, this._secretBuffers);
    }
    if (attachment.path !== undefined) {
      redactFile(attachment.path, this._secretBuffers);
    }
  }

  private _redactStream(stream: Array<string | Buffer>): void {
    stream.forEach((chunk, index) => {
      if (typeof chunk === 'string') {
        stream[index] = redactText(chunk, this._secretStrings);
      } else if (Buffer.isBuffer(chunk)) {
        stream[index] = redactSecrets(chunk, this._secretBuffers);
      }
    });
  }
}
