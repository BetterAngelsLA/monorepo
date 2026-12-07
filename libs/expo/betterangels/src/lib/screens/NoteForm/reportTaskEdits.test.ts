import { AnalyticsEvent, TaskStatusUpdateSource } from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import { reportTaskEdits, snapshotPersistedTasks } from './reportTaskEdits';

const mocks = vi.hoisted(() => ({ captureAnalytics: vi.fn() }));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
});

type FormTask = {
  id: string;
  summary: string;
  description: string;
  status: TaskStatusEnum;
  teamId: string | null;
  assigneeId: string | null;
};

/** A task the interaction form loaded, and the form's copy of it. */
function loadedTask(): FormTask {
  return {
    id: 'task-1',
    summary: 'Call the client',
    description: '',
    status: TaskStatusEnum.ToDo,
    teamId: null,
    assigneeId: null,
  };
}

function formTask(overrides: Partial<FormTask> = {}): FormTask {
  return { ...loadedTask(), ...overrides };
}

function captures(event: string) {
  return mocks.captureAnalytics.mock.calls.filter(([name]) => name === event);
}

it('reports a content edit', () => {
  reportTaskEdits(
    [formTask({ description: 'Left a voicemail' })],
    snapshotPersistedTasks([loadedTask()]),
  );

  expect(captures(AnalyticsEvent.TaskUpdated)).toEqual([
    [
      AnalyticsEvent.TaskUpdated,
      { source: TaskStatusUpdateSource.InteractionForm },
    ],
  ]);
  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toEqual([]);
});

it('reports a status change without calling it an edit', () => {
  reportTaskEdits(
    [formTask({ status: TaskStatusEnum.Completed })],
    snapshotPersistedTasks([loadedTask()]),
  );

  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toEqual([
    [
      AnalyticsEvent.TaskStatusUpdated,
      {
        from: 'to_do',
        to: 'completed',
        source: TaskStatusUpdateSource.InteractionForm,
      },
    ],
  ]);
  expect(captures(AnalyticsEvent.TaskUpdated)).toEqual([]);
});

it('reports both when the save changes content and status', () => {
  reportTaskEdits(
    [
      formTask({
        description: 'Left a voicemail',
        status: TaskStatusEnum.InProgress,
      }),
    ],
    snapshotPersistedTasks([loadedTask()]),
  );

  expect(captures(AnalyticsEvent.TaskUpdated)).toHaveLength(1);
  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toHaveLength(1);
});

it('reports nothing for a task the form added', () => {
  // No snapshot entry: the save creates it, which `task_created` reports.
  reportTaskEdits(
    [formTask({ id: 'temp-1' })],
    snapshotPersistedTasks([loadedTask()]),
  );

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('reports nothing when the form cleared a select that was already empty', () => {
  // A picker reports `''` for "nothing selected"; the API says `null`. They are
  // the same value, so this is not an edit.
  reportTaskEdits(
    [formTask({ teamId: '', assigneeId: '' })],
    snapshotPersistedTasks([loadedTask()]),
  );

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('reports each change once across repeated saves', () => {
  const persisted = snapshotPersistedTasks([loadedTask()]);
  const edited = [formTask({ description: 'Left a voicemail' })];

  reportTaskEdits(edited, persisted);
  reportTaskEdits(edited, persisted);

  expect(captures(AnalyticsEvent.TaskUpdated)).toHaveLength(1);
});
