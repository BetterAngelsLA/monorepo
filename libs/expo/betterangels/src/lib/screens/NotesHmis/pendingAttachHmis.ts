import * as SecureStore from 'expo-secure-store';
import { ServiceRequestTypeEnum } from '../../apollo';
import type {
  DraftTask,
  LocationDraft,
  ServicesDraft,
} from './NoteFormHmis/formSchema';
import type { TBucket } from './utils/splitBucket';

type TPendingAttachActions = {
  applyLocation: (noteHmisId: string, location: NonNullable<LocationDraft>) => Promise<void>;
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
};

const KEY_PREFIX = 'hmis.pending-note-attach.';

function storageKey(noteHmisId: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(noteHmisId)}`;
}

/**
 * Remember the attachments that did not finish after Clarity created the note.
 * The value is the only copy of what the user entered, so it goes to the
 * keychain, not AsyncStorage; it is deleted as soon as a retry succeeds.
 */
export async function storePendingAttachHmis(
  pending: TPendingAttach,
): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(storageKey(pending.noteHmisId), JSON.stringify(pending), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    });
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

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray((parsed as TPendingAttach).steps)
    ) {
      return null;
    }

    return parsed as TPendingAttach;
  } catch {
    return null;
  }
}

export async function clearPendingAttachHmis(noteHmisId: string): Promise<void> {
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
  }
}

/** The steps still outstanding after a failed create, from its submit state. */
export function buildPendingStepsHmis(args: {
  services?: ServicesDraft;
  location?: LocationDraft;
  tasks?: DraftTask[];
  applied: Record<string, boolean>;
}): TPendingAttachStep[] {
  const { applied, location, services, tasks } = args;
  const steps: TPendingAttachStep[] = [];

  if (location && !applied.location) {
    steps.push({ key: 'location', location });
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

  return steps;
}

/** Run the outstanding steps in order; any failure leaves the record intact. */
export async function retryPendingAttachStepsHmis(
  pending: TPendingAttach,
  actions: TPendingAttachActions,
): Promise<void> {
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
  }
}
