import {
  AnalyticsEvent,
  TaskStatusUpdateSource,
  TaskUpdateSource,
  captureAnalytics,
  toAnalyticsValue,
} from '../../analytics';
import {
  type TaskFields,
  formTaskFields,
  hasContentChanges,
  hasStatusChange,
} from '../../util/taskChanges';
import type { TNoteFormInputs } from './schema';

/**
 * What the interaction form loaded, keyed by the row's id.
 *
 * The form holds a copy of each task, so a save can only say what changed if it
 * remembers what it started from. Tasks added in the form have no id to key on:
 * their creation is `task_created`, reported by `reportPersistedTasks`.
 */
export type PersistedTasks = Map<string, TaskFields>;

export function snapshotPersistedTasks(
  tasks: TNoteFormInputs['tasks'],
): PersistedTasks {
  const snapshot: PersistedTasks = new Map();

  for (const task of tasks) {
    if (task.id) snapshot.set(task.id, formTaskFields(task));
  }

  return snapshot;
}

/**
 * Reports the edits an interaction save persisted.
 *
 * Runs beside `reportPersistedTasks` in the same success paths — a task added
 * here is created by the save, while a task the form loaded is only changed by
 * it — so the two never report the same task twice. The snapshot is advanced
 * after reporting, so a second save from the same form reports only what
 * changed since the first.
 *
 * `to` is the status the form submitted: the note mutation returns the note,
 * not the rows it wrote, so there is no per-task echo to read instead.
 */
export function reportTaskEdits(
  tasks: TNoteFormInputs['tasks'],
  persisted: PersistedTasks,
): void {
  for (const task of tasks) {
    const id = task.id;
    const previous = id ? persisted.get(id) : undefined;

    if (!id || !previous) continue;

    const next = formTaskFields(task);

    if (hasContentChanges(next, previous)) {
      captureAnalytics(AnalyticsEvent.TaskUpdated, {
        source: TaskUpdateSource.InteractionForm,
      });
    }

    if (hasStatusChange(next, previous)) {
      captureAnalytics(AnalyticsEvent.TaskStatusUpdated, {
        from: toAnalyticsValue(previous.status),
        to: toAnalyticsValue(next.status),
        source: TaskStatusUpdateSource.InteractionForm,
      });
    }

    persisted.set(id, next);
  }
}
