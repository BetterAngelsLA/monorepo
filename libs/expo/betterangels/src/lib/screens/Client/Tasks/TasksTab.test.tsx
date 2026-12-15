import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import {
  AnalyticsEvent,
  TaskAccessSource,
  TaskCreationSource,
} from '../../../analytics';
import { TasksTab } from './TasksTab';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  navigate: vi.fn(),
  createTask: vi.fn(),
  showSnackbar: vi.fn(),
  showModalScreen: vi.fn(),
  task: { id: 'task-1', summary: 'Call the client' },
  validatedTeamId: null as string | null,
  taskFormInitialValues: undefined as { teamId?: string | null } | undefined,
}));

const FLOW_ID = '018f4c0e-0000-7000-8000-000000000001';

vi.mock('expo-router', () => ({
  router: { navigate: mocks.navigate },
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.createTask],
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  IconButton: ({ onPress }: { onPress?: () => void }) => (
    <Text onPress={onPress}>add</Text>
  ),
  SearchBar: () => null,
  TextRegular: () => null,
}));

vi.mock('@monorepo/expo/shared/icons', () => ({
  PlusIcon: () => null,
}));

vi.mock('../../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../../analytics')>(
      '../../../analytics',
    );

  return {
    ...actual,
    captureAnalytics: mocks.captureAnalytics,
    createFlowId: () => FLOW_ID,
  };
});

vi.mock('../../../hooks', () => ({
  useActiveOrgId: () => 'org-1',
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../../providers', () => ({
  useModalScreen: () => ({ showModalScreen: mocks.showModalScreen }),
}));

vi.mock('../../../state', () => ({
  useValidatedTeamPreference: () => ({
    teamId: mocks.validatedTeamId,
    isResolved: true,
  }),
}));

vi.mock('../../../ui-components', () => ({
  ModelFilters: () => null,
  TaskCard: ({ onPress }: { onPress: (task: unknown) => void }) => (
    <Text onPress={() => onPress(mocks.task)}>task</Text>
  ),
  TaskForm: ({
    initialValues,
    onSubmit,
  }: {
    initialValues?: { teamId?: string | null };
    onSubmit: (task: unknown) => void;
  }) => {
    mocks.taskFormInitialValues = initialValues;

    return (
      <Text onPress={() => onSubmit({ summary: 'Call', status: 'ToDo' })}>
        submit task
      </Text>
    );
  },
  TaskList: ({
    renderHeader,
    renderItem,
  }: {
    renderHeader: (visible: number, total: number) => ReactNode;
    renderItem: (task: unknown) => ReactNode;
  }) => (
    <>
      {renderHeader(1, 1)}
      {renderItem(mocks.task)}
    </>
  ),
  toModelFilterValues: () => ({}),
}));

const client = {
  clientProfile: { id: 'client-1' },
} as unknown as Parameters<typeof TasksTab>[0]['client'];

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  mocks.navigate.mockReset();
  mocks.createTask.mockReset();
  mocks.showSnackbar.mockReset();
  mocks.showModalScreen.mockReset();
  mocks.validatedTeamId = null;
  mocks.taskFormInitialValues = undefined;
  mocks.createTask.mockResolvedValue({
    data: { createTask: { __typename: 'TaskType', id: 'task-1' } },
  });
});

it('reports a task opened from the client profile tab', async () => {
  const view = await render(<TasksTab client={client} />);

  await fireEvent.press(view.getByText('task'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskViewed,
    { source: TaskAccessSource.ClientProfileTasksTab },
  );

  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/task/task-1',
    params: { arrivedFrom: '/client/client-1?newTab=Tasks' },
  });
});

it('reports the form opening and the task it created', async () => {
  const view = await render(<TasksTab client={client} />);

  await fireEvent.press(view.getByText('add'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskFormOpened,
    {
      source: TaskCreationSource.ClientProfileTasksTab,
      mode: 'create',
      flow_id: FLOW_ID,
    },
  );

  const close = vi.fn();
  const content = await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close }),
  );

  await fireEvent.press(content.getByText('submit task'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskCreated,
    {
      source: TaskCreationSource.ClientProfileTasksTab,
      flow_id: FLOW_ID,
    },
  );
  expect(close).toHaveBeenCalled();
});

it('seeds a new task with the active organization validated team', async () => {
  mocks.validatedTeamId = 'team-1';

  const view = await render(<TasksTab client={client} />);

  await fireEvent.press(view.getByText('add'));

  await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close: vi.fn() }),
  );

  expect(mocks.taskFormInitialValues).toEqual({ teamId: 'team-1' });
});

it('keeps the form open when the server refuses the task', async () => {
  mocks.createTask.mockResolvedValue({
    data: {
      createTask: {
        __typename: 'OperationInfo',
        messages: [{ message: 'Not allowed' }],
      },
    },
  });

  const view = await render(<TasksTab client={client} />);

  await fireEvent.press(view.getByText('add'));

  const close = vi.fn();
  const content = await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close }),
  );

  await fireEvent.press(content.getByText('submit task'));

  expect(mocks.showSnackbar).toHaveBeenCalledWith({
    message: 'Not allowed',
    type: 'error',
  });
  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskCreated,
    expect.anything(),
  );
  expect(close).not.toHaveBeenCalled();
});

it('reports no creation when the response carries no task', async () => {
  // Only a returned `TaskType` is a created task; the positive check, not
  // "anything that is not an OperationInfo".
  mocks.createTask.mockResolvedValue({ data: {} });

  const view = await render(<TasksTab client={client} />);

  await fireEvent.press(view.getByText('add'));

  const content = await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close: vi.fn() }),
  );

  await fireEvent.press(content.getByText('submit task'));

  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskCreated,
    expect.anything(),
  );
});
