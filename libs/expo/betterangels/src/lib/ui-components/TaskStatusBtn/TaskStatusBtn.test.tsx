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
  captureAnalytics: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.mutate],
  useApolloClient: () => ({
    cache: {
      identify: vi.fn(),
      modify: vi.fn(),
    },
  }),
}));

vi.mock('../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../SelectStatus', () => ({
  __esModule: true,
  default: (props: { onChange: (status: string) => void }) => {
    mocks.onChange = props.onChange;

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
  mocks.onChange = undefined;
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
      from: TaskStatusEnum.ToDo,
      to: TaskStatusEnum.Completed,
      source: TaskStatusUpdateSource.TaskCard,
    },
  );
});

it('does not record a refused update', async () => {
  mocks.mutate.mockResolvedValue({
    data: {
      updateTask: {
        __typename: 'OperationInfo',
        messages: [{ message: 'not allowed' }],
      },
    },
  });

  await changeStatus();

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('does not record or mutate when the current status is selected again', async () => {
  await changeStatus(TaskStatusEnum.ToDo);

  expect(mocks.mutate).not.toHaveBeenCalled();
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});
