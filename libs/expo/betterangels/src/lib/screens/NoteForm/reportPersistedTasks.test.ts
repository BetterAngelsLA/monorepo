import {
  AnalyticsEvent,
  TaskCreationSource,
  TaskPersistence,
} from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import { reportPersistedTasks } from './reportPersistedTasks';
import type { TNoteFormInputs } from './schema';

const mocks = vi.hoisted(() => ({ captureAnalytics: vi.fn() }));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
});

function task(summary: string, analyticsFlowId?: string) {
  return {
    id: 'temp-1',
    summary,
    description: '',
    status: TaskStatusEnum.ToDo,
    teamId: null,
    assigneeId: null,
    analyticsFlowId,
  };
}

function tasks(...items: ReturnType<typeof task>[]) {
  return items as unknown as TNoteFormInputs['tasks'];
}

it('reports each task added in the form as persisted by the save', () => {
  reportPersistedTasks(
    tasks(task('Call the client', 'flow-1'), task('Book transport', 'flow-2')),
  );

  expect(mocks.captureAnalytics).toHaveBeenNthCalledWith(
    1,
    AnalyticsEvent.TaskCreated,
    {
      source: TaskCreationSource.InteractionForm,
      flow_id: 'flow-1',
      persistence: TaskPersistence.InteractionSave,
    },
  );
  expect(mocks.captureAnalytics).toHaveBeenNthCalledWith(
    2,
    AnalyticsEvent.TaskCreated,
    {
      source: TaskCreationSource.InteractionForm,
      flow_id: 'flow-2',
      persistence: TaskPersistence.InteractionSave,
    },
  );
});

it('does not report tasks the form only loaded', () => {
  // A persisted task has no flow id: it became durable at an earlier save, and
  // reporting it here would count it again on every later save.
  reportPersistedTasks(tasks(task('Existing task')));

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('reports nothing for an interaction saved without tasks', () => {
  reportPersistedTasks(tasks());

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('does not report the same task again on a repeated save', () => {
  const reportedFlowIds = new Set<string>();

  reportPersistedTasks(
    tasks(task('Call the client', 'flow-1')),
    reportedFlowIds,
  );
  reportPersistedTasks(
    tasks(task('Call the client', 'flow-1')),
    reportedFlowIds,
  );

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(1);
  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskCreated,
    {
      source: TaskCreationSource.InteractionForm,
      flow_id: 'flow-1',
      persistence: TaskPersistence.InteractionSave,
    },
  );
});
