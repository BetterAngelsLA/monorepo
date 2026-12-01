import {
  AnalyticsEvent,
  TaskCreationSource,
  TaskPersistence,
  captureAnalytics,
} from '../../analytics';
import type { TNoteFormInputs } from './schema';

/**
 * Reports the follow-up tasks that became durable with an interaction save.
 *
 * A task added to the form is not persisted by its own modal — it is written by
 * the mutation that saves the interaction owning it, whichever that is. So this
 * runs after a successful create *and* after a successful update, from the form
 * values that mutation was built from, and reports only the tasks added here.
 *
 * A draft task carries `analyticsFlowId` from the moment the task modal opens
 * (see `DraftTask`), so this walks the form's own type — no widening cast, and
 * a task loaded from the server has no id to report.
 */
export function reportPersistedTasks(
  tasks: TNoteFormInputs['tasks'],
  reportedFlowIds: Set<string> = new Set<string>(),
): void {
  for (const task of tasks) {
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
