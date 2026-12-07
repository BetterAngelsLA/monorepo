import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { ServiceRequestTypeEnum } from '../../apollo';
import type {
  DraftTask,
  LocationDraft,
  ServicesDraft,
} from './NoteFormHmis/formSchema';
import type { TBucket } from './utils/splitBucket';

type TPendingAttachActions = {
  applyLocation: (
    noteHmisId: string,
    location: NonNullable<LocationDraft>,
  ) => Promise<void>;
  applyServices: (
    noteHmisId: string,
    type: ServiceRequestTypeEnum,
    bucket: TBucket,
  ) => Promise<void>;
  applyTasks: (
    tasks: DraftTask[],
    noteHmisId: string,
    clientHmisId: string,
  ) => Promise<void>;
};

export type TPendingAttachStep =
  | { key: 'location'; location: NonNullable<LocationDraft> }
  | {
      key: `services-${ServiceRequestTypeEnum}`;
      type: ServiceRequestTypeEnum;
      bucket: TBucket;
    }
  | { key: 'tasks'; tasks: DraftTask[] };

export type TPendingAttach = {
  clientHmisId: string;
  /** The Clarity host the note belongs to; note ids are only unique per host. */
  hmisBaseUrl: string;
  noteHmisId: string;
  steps: TPendingAttachStep[];
  /** When the record was written; stale records are pruned on read. */
  createdAt: number;
};

const KEY_PREFIX = 'hmis.pending-note-attach.';
const INDEX_KEY = 'hmis.pending-note-attach.index';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function isCompletePendingLocationHmis(
  value: unknown,
): value is NonNullable<LocationDraft> {
  if (!value || typeof value !== 'object') return false;

  const location = value as LocationDraft;

  return (
    typeof location?.latitude === 'number' &&
    typeof location?.longitude === 'number' &&
    typeof location?.formattedAddress === 'string'
  );
}

function isPendingStep(value: unknown): value is TPendingAttachStep {
  if (!value || typeof value !== 'object') return false;

  const step = value as Partial<TPendingAttachStep>;

  switch (step.key) {
    case 'location':
      return isCompletePendingLocationHmis(step.location);
    case 'tasks':
      return Array.isArray(step.tasks);
    case `services-${ServiceRequestTypeEnum.Provided}`:
    case `services-${ServiceRequestTypeEnum.Requested}`: {
      const bucket = (step as { bucket?: unknown }).bucket;
      const expectedType =
        step.key === `services-${ServiceRequestTypeEnum.Provided}`
          ? ServiceRequestTypeEnum.Provided
          : ServiceRequestTypeEnum.Requested;

      return (
        typeof bucket === 'object' &&
        (step as { type?: unknown }).type === expectedType
      );
    }
    default:
      return false;
  }
}

function isPendingAttach(value: unknown): value is TPendingAttach {
  if (!value || typeof value !== 'object') return false;

  const pending = value as Partial<TPendingAttach>;

  return (
    typeof pending.clientHmisId === 'string' &&
    (typeof pending.hmisBaseUrl === 'string' ||
      pending.hmisBaseUrl === undefined) &&
    typeof pending.noteHmisId === 'string' &&
    typeof pending.createdAt === 'number' &&
    Array.isArray(pending.steps) &&
    pending.steps.every(isPendingStep)
  );
}

function encodeKeyPart(value: string): string {
  // SecureStore keys allow only [A-Za-z0-9_.-]. Hex-encode every code point so
  // the mapping is injective, including '_' and '.'; the host is part of the
  // key because note ids are only unique per Clarity instance.
  return Array.from(value)
    .map((char) => char.codePointAt(0)!.toString(16).padStart(2, '0'))
    .join('');
}

function storageKey(hmisBaseUrl: string, noteHmisId: string): string {
  return `${KEY_PREFIX}${encodeKeyPart(hmisBaseUrl)}.${encodeKeyPart(
    noteHmisId,
  )}`;
}

/** The pre-host key format, kept byte-for-byte so a queued draft survives an update. */
function legacyStorageKey(noteHmisId: string): string {
  // This is the exact encoder shipped before host-scoped keys. It preserves
  // word characters and hex-escapes the rest with `_<code>_`; it is not the
  // newer all-hex encoder and not `encodeURIComponent`.
  const safe = noteHmisId.replace(
    /[^\w.-]/g,
    (char) => `_${char.charCodeAt(0).toString(16)}_`,
  );

  return `${KEY_PREFIX}${safe}`;
}

async function rememberPendingKey(key: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    const keys: string[] = raw ? JSON.parse(raw) : [];

    if (!keys.includes(key)) {
      await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([...keys, key]));
    }

    return true;
  } catch {
    // Without an index entry sign-out cannot find the record, so the caller
    // must not report the pending attach as safely queued.
    return false;
  }
}

async function forgetPendingKey(key: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    if (!raw) return;

    const keys: string[] = JSON.parse(raw);
    const next = keys.filter((entry) => entry !== key);

    if (next.length) {
      await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(next));
    } else {
      await AsyncStorage.removeItem(INDEX_KEY);
    }
  } catch {
    // Same as above: best effort.
  }
}

async function deleteStoredKey(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Nothing useful to do; the record still expires after 7 days.
  }
}

export async function storePendingAttachHmis(
  pending: Omit<TPendingAttach, 'createdAt'> & { createdAt?: number },
): Promise<boolean> {
  try {
    const key = storageKey(pending.hmisBaseUrl, pending.noteHmisId);

    await SecureStore.setItemAsync(
      key,
      JSON.stringify({ ...pending, createdAt: Date.now() }),
      {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
      },
    );
    if (!(await rememberPendingKey(key))) {
      await deleteStoredKey(key);
      return false;
    }

    return true;
  } catch (error) {
    // The value is PHI; never log it. The caller still tells the user the
    // note was saved with details missing.
    console.error('[pendingAttachHmis] store failed', {
      name: error instanceof Error ? error.name : 'unknown',
    });
    return false;
  }
}

export async function getPendingAttachHmis(
  noteHmisId: string,
  expected: { clientHmisId: string; hmisBaseUrl: string },
): Promise<TPendingAttach | null> {
  const key = storageKey(expected.hmisBaseUrl, noteHmisId);
  const legacyKey = legacyStorageKey(noteHmisId);

  try {
    let raw = await SecureStore.getItemAsync(key);
    let legacy = false;

    // Old builds wrote a host-less key. Read it once, stamp the host we are
    // currently talking to, and move it to the new key so queued drafts are
    // not lost on upgrade.
    if (!raw) {
      raw = await SecureStore.getItemAsync(legacyKey);
      legacy = !!raw;
    }

    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);

    if (!isPendingAttach(parsed)) {
      await deleteStoredKey(key);
      await deleteStoredKey(legacyKey);
      await forgetPendingKey(key);
      await forgetPendingKey(legacyKey);
      await forgetPendingKey(noteHmisId);

      return null;
    }

    if (Date.now() - parsed.createdAt > MAX_AGE_MS) {
      await deleteStoredKey(key);
      await deleteStoredKey(legacyKey);
      await forgetPendingKey(key);
      await forgetPendingKey(legacyKey);
      await forgetPendingKey(noteHmisId);

      return null;
    }

    if (parsed.hmisBaseUrl === undefined) {
      parsed.hmisBaseUrl = expected.hmisBaseUrl;
    }

    // A mismatch means this key belongs to another client/host. Do not delete
    // it: it is the only copy of that note's work and may still be recoverable
    // under the host it was written against.
    if (
      parsed.clientHmisId !== expected.clientHmisId ||
      parsed.hmisBaseUrl !== expected.hmisBaseUrl
    ) {
      return null;
    }

    if (legacy) {
      await SecureStore.setItemAsync(key, JSON.stringify(parsed), {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
      });
      await deleteStoredKey(legacyKey);
      await forgetPendingKey(legacyKey);
      await forgetPendingKey(noteHmisId);
      await rememberPendingKey(key);
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingAttachHmis(
  noteHmisId: string,
  hmisBaseUrl: string,
): Promise<void> {
  const key = storageKey(hmisBaseUrl, noteHmisId);

  const legacyKey = legacyStorageKey(noteHmisId);

  await deleteStoredKey(key);
  await deleteStoredKey(legacyKey);
  await forgetPendingKey(key);
  await forgetPendingKey(legacyKey);
  await forgetPendingKey(noteHmisId);
}

/** Delete every pending record; called from the user-session teardown. */
export async function clearAllPendingAttachHmis(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    if (!raw) return;

    const keys: string[] = JSON.parse(raw);
    await Promise.all(
      keys.map((entry) =>
        deleteStoredKey(
          entry.startsWith(KEY_PREFIX) ? entry : legacyStorageKey(entry),
        ),
      ),
    );
    await AsyncStorage.removeItem(INDEX_KEY);
  } catch {
    // Session teardown is best effort; the records still expire after 7 days.
  }
}

export function pendingStepLabelHmis(step: TPendingAttachStep): string {
  switch (step.key) {
    case 'location':
      return 'location';
    case 'tasks':
      return 'follow-up tasks';
    case `services-${ServiceRequestTypeEnum.Provided}`:
      return 'provided services';
    case `services-${ServiceRequestTypeEnum.Requested}`:
      return 'requested services';
    default:
      return 'details';
  }
}

/** The steps still outstanding after a failed create, from its submit state. */
export type TBuildPendingStepsHmisResult = {
  steps: TPendingAttachStep[];
  /** A location was entered but cannot be retried because it has no point. */
  droppedLocation: boolean;
};

export function buildPendingStepsHmis(args: {
  services?: ServicesDraft;
  location?: LocationDraft;
  tasks?: DraftTask[];
  applied: Record<string, boolean>;
}): TBuildPendingStepsHmisResult {
  const { applied, location, services, tasks } = args;
  const steps: TPendingAttachStep[] = [];
  let droppedLocation = false;

  if (location && !applied.location) {
    if (isCompletePendingLocationHmis(location)) {
      steps.push({ key: 'location', location });
    } else {
      // The caller says the location was saved with the note, but a retry
      // could not attach it without a point. Keep the loss visible instead of
      // quietly omitting the step.
      droppedLocation = true;
    }
  }

  if (tasks?.length && !applied.tasks) {
    steps.push({ key: 'tasks', tasks });
  }

  for (const type of [
    ServiceRequestTypeEnum.Provided,
    ServiceRequestTypeEnum.Requested,
  ]) {
    const bucket = services?.[type];

    if (bucket && !applied[`services-${type}`]) {
      if ((bucket.serviceRequests ?? []).length > 0) {
        steps.push({ key: `services-${type}`, type, bucket });
      }
    }
  }

  return { steps, droppedLocation };
}

/**
 * Run the outstanding steps in order, persisting the remaining list after
 * each success. A mid-run failure therefore resumes with only the un-run steps.
 */
export async function retryPendingAttachStepsHmis(
  pending: TPendingAttach,
  actions: TPendingAttachActions,
  onProgress?: (pending: TPendingAttach) => Promise<void> | void,
): Promise<void> {
  let remaining = pending.steps;

  for (const step of pending.steps) {
    if (step.key === 'location') {
      await actions.applyLocation(pending.noteHmisId, step.location);
    } else if (step.key === 'tasks') {
      await actions.applyTasks(
        step.tasks,
        pending.noteHmisId,
        pending.clientHmisId,
      );
    } else {
      await actions.applyServices(pending.noteHmisId, step.type, step.bucket);
    }

    remaining = remaining.slice(1);

    // Persist after every step: a later failure must not replay this one.
    await onProgress?.({ ...pending, steps: remaining });
  }
}
