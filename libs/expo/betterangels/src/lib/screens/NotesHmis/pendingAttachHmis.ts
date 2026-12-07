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
  noteHmisId: string;
  steps: TPendingAttachStep[];
  /** When the record was written; stale records are pruned on read. */
  createdAt: number;
};

const KEY_PREFIX = 'hmis.pending-note-attach.';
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
    typeof pending.noteHmisId === 'string' &&
    typeof pending.createdAt === 'number' &&
    Array.isArray(pending.steps) &&
    pending.steps.every(isPendingStep)
  );
}

function storageKey(noteHmisId: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(noteHmisId)}`;
}

/**
 * Remember the attachments that did not finish after Clarity created the note.
 * The value is the only copy of what the user entered, so it goes to the
 * keychain, not AsyncStorage; it is deleted as soon as a retry succeeds.
 */
export async function storePendingAttachHmis(
  pending: Omit<TPendingAttach, 'createdAt'> & { createdAt?: number },
): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(
      storageKey(pending.noteHmisId),
      JSON.stringify({ ...pending, createdAt: Date.now() }),
      {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
      },
    );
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
): Promise<TPendingAttach | null> {
  try {
    const raw = await SecureStore.getItemAsync(storageKey(noteHmisId));

    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);

    if (!isPendingAttach(parsed)) {
      await clearPendingAttachHmis(noteHmisId);

      return null;
    }

    if (Date.now() - parsed.createdAt > MAX_AGE_MS) {
      await clearPendingAttachHmis(noteHmisId);

      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingAttachHmis(
  noteHmisId: string,
): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(storageKey(noteHmisId));
  } catch {
    // Nothing useful to do; the retry path clears it again on success.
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
      steps.push({ key: `services-${type}`, type, bucket });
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
