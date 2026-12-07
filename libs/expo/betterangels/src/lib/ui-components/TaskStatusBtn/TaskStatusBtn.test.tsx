/**
 * The shared task status control.
 *
 * The update is only a success if the mutation returns `TaskType`; an
 * `OperationInfo` refusal must not look like a status change in analytics.
 */
import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AnalyticsEvent, TaskStatusUpdateSource } from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import { TaskStatusBtn } from './TaskStatusBtn';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  showSnackbar: vi.fn(),
  onChange: undefined as ((status: string) => void) | undefined,
  value: undefined as string | undefined,
  captureAnalytics: vi.fn(),
  identify: vi.fn((ref: { id: string }) => `TaskType:${ref.id}`),
  modify: vi.fn(),
  /**
   * The mutation's `update(cache)` callback, captured from the options.
   *
   * The mocked hook never runs it, so a test that cares about the cache has to
   * call it with the response the mutation returned.
   */
  updateCache: undefined as
    ((cache: unknown, result: { data?: unknown }) => void) | undefined,
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: (
    _document: unknown,
    options?: {
      update?: (cache: unknown, result: { data?: unknown }) => void;
    },
  ) => {
    mocks.updateCache = options?.update;

    return [mocks.mutate];
  },
  useApolloClient: () => ({
    cache: {
      identify: mocks.identify,
      modify: mocks.modify,
    },
  }),
}));

vi.mock('../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../SelectStatus', () => ({
  __esModule: true,
  default: (props: { onChange: (status: string) => void; value: string }) => {
    mocks.onChange = props.onChange;
    mocks.value = props.value;

    return <Text>status control</Text>;
  },
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

beforeEach(() => {
  mocks.mutate.mockReset();
  mocks.showSnackbar.mockReset();
  mocks.captureAnalytics.mockReset();
  mocks.identify.mockClear();
  mocks.modify.mockClear();
  mocks.onChange = undefined;
  mocks.value = undefined;
  mocks.updateCache = undefined;
});

async function changeStatus(next = TaskStatusEnum.Completed) {
  await render(
    <TaskStatusBtn
      id="task-1"
      status={TaskStatusEnum.ToDo}
      source={TaskStatusUpdateSource.TaskCard}
    />,
  );

  await act(async () => {
    mocks.onChange?.(next);
  });
}

it('records the transition when the mutation succeeds', async () => {
  mocks.mutate.mockResolvedValue({
    data: {
      updateTask: {
        __typename: 'TaskType',
        id: 'task-1',
        status: TaskStatusEnum.Completed,
        updatedAt: '2026-11-30T12:00:00.000Z',
      },
    },
  });

  await changeStatus();

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskStatusUpdated,
    {
      // The domain enum is lowered, so `from`/`to` read like every other value.
      from: 'to_do',
      to: 'completed',
      source: TaskStatusUpdateSource.TaskCard,
    },
  );
  expect(mocks.value).toBe(TaskStatusEnum.Completed);
});

it('reports the status the server persisted, not the one requested', async () => {
  mocks.mutate.mockResolvedValue({
    data: {
      updateTask: {
        __typename: 'TaskType',
        id: 'task-1',
        // The server answered with a different status than the one asked for.
        status: TaskStatusEnum.InProgress,
        updatedAt: '2026-11-30T12:00:00.000Z',
      },
    },
  });

  await changeStatus(TaskStatusEnum.Completed);

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskStatusUpdated,
    {
      from: 'to_do',
      to: 'in_progress',
      source: TaskStatusUpdateSource.TaskCard,
    },
  );
  expect(mocks.value).toBe(TaskStatusEnum.InProgress);
});

it('records nothing when the server returns no status', async () => {
  const response = {
    data: {
      updateTask: {
        __typename: 'TaskType',
        id: 'task-1',
        status: null,
        updatedAt: '2026-11-30T12:00:00.000Z',
      },
    },
  };

  mocks.mutate.mockResolvedValue(response);

  await changeStatus();

  // A moved status the server did not confirm is not a transition: the control
  // keeps what it had and nothing is reported.
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
  expect(mocks.value).toBe(TaskStatusEnum.ToDo);

  // The cache keeps the status it had too, so the pill and the list agree.
  mocks.updateCache?.(
    { identify: mocks.identify, modify: mocks.modify },
    response,
  );

  const modifier = mocks.modify.mock.calls[0][0] as {
    fields: { status: (existing: unknown) => unknown };
  };

  expect(modifier.fields.status(TaskStatusEnum.InProgress)).toBe(
    TaskStatusEnum.InProgress,
  );
});

it('surfaces a refused update without recording it', async () => {
  mocks.mutate.mockResolvedValue({
    data: {
      updateTask: {
        __typename: 'OperationInfo',
        messages: [{ message: 'not allowed' }],
      },
    },
  });

  await changeStatus();

  // The only reason the server gave is the worker's only clue: the control
  // stays where it was, so a silent refusal reads as a dead button.
  expect(mocks.showSnackbar).toHaveBeenCalledWith({
    message: 'not allowed',
    type: 'error',
  });
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
  // The control must not show a status the server refused.
  expect(mocks.value).toBe(TaskStatusEnum.ToDo);
});

it('rolls the control and the cache back when the mutation throws', async () => {
  mocks.mutate.mockRejectedValue(new Error('network down'));

  await changeStatus();

  expect(mocks.showSnackbar).toHaveBeenCalledWith({
    message: 'Something went wrong. Please try again.',
    type: 'error',
  });
  expect(mocks.value).toBe(TaskStatusEnum.ToDo);
  expect(mocks.modify).toHaveBeenCalledWith({
    id: 'TaskType:task-1',
    fields: { status: expect.any(Function) },
  });

  // The rollback must restore the status the control showed, not just exist.
  const rollback = mocks.modify.mock.calls[0][0] as {
    fields: { status: () => unknown };
  };

  expect(rollback.fields.status()).toBe(TaskStatusEnum.ToDo);
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('treats a response with no task as a failure', async () => {
  mocks.mutate.mockResolvedValue({ data: {} });

  await changeStatus();

  expect(mocks.showSnackbar).toHaveBeenCalledWith({
    message: 'Something went wrong. Please try again.',
    type: 'error',
  });
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('does not record or mutate when the current status is selected again', async () => {
  await changeStatus(TaskStatusEnum.ToDo);

  expect(mocks.mutate).not.toHaveBeenCalled();
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});
