import {
  AnalyticsEvent,
  TaskCreationSource,
  TaskPersistence,
  captureAnalytics,
} from '../../analytics';
import type { TNoteFormInputs } from './schema';

/**
 * A follow-up task added in the interaction form.
 *
 * `NoteTasks` generates the flow id when the modal opens for a task that does
 * not exist yet, and keeps it on the draft until the interaction is saved. A
 * task the form merely loaded from the server carries none.
 */
type TaskWithFlowId = TNoteFormInputs['tasks'][number] & {
  analyticsFlowId?: string;
};

/**
 * Reports the follow-up tasks that became durable with an interaction save.
 *
 * A task added to the form is not persisted by its own modal — it is written by
 * the mutation that saves the interaction owning it, whichever that is. So this
 * runs after a successful create *and* after a successful update, from the form
 * values that mutation was built from, and reports only the tasks added here.
 */
export function reportPersistedTasks(
  tasks: TNoteFormInputs['tasks'],
  reportedFlowIds: Set<string> = new Set<string>(),
): void {
  for (const task of tasks as readonly TaskWithFlowId[]) {
    const flowId = task.analyticsFlowId;

    if (!flowId || reportedFlowIds.has(flowId)) continue;

    reportedFlowIds.add(flowId);

    captureAnalytics(AnalyticsEvent.TaskCreated, {
      source: TaskCreationSource.InteractionForm,
      flow_id: flowId,
      persistence: TaskPersistence.InteractionSave,
    });
  }
}
