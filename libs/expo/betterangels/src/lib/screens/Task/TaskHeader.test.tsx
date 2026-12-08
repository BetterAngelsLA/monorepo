/**
 * The task detail header.
 *
 * Its edit form is the only surface that updates a task, so the funnel's edit
 * completion (`task_updated`) and the status change the form can carry are both
 * reported from here — and only from a confirmed `TaskType`.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import {
  AnalyticsEvent,
  TaskStatusUpdateSource,
  TaskUpdateSource,
} from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import type { TaskQuery } from './__generated__/Task.generated';
import TaskHeader from './TaskHeader';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  showSnackbar: vi.fn(),
  showModalScreen: vi.fn(),
  updateTask: vi.fn(),
  formValues: {
    summary: 'Call the client',
    description: '',
    status: 'TO_DO' as string,
    teamId: null as string | null,
    assigneeId: null as string | null,
  },
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  EditButton: ({ onClick }: { onClick?: () => void }) => (
    <Text onPress={onClick}>edit</Text>
  ),
  TextRegular: ({ children }: { children?: ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.updateTask],
}));

vi.mock('expo-router', () => ({
  router: { navigate: vi.fn(), replace: vi.fn(), back: vi.fn() },
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../providers', () => ({
  useModalScreen: () => ({ showModalScreen: mocks.showModalScreen }),
}));

vi.mock('../../ui-components', () => ({
  TaskForm: ({ onSubmit }: { onSubmit: (data: unknown) => void }) => (
    <Text onPress={() => onSubmit(mocks.formValues)}>submit task form</Text>
  ),
}));

const task = {
  id: 'task-1',
  summary: 'Call the client',
  description: '',
  status: TaskStatusEnum.ToDo,
  team: null,
  assignee: null,
  organization: null,
} as unknown as TaskQuery['task'];

function confirmedUpdate(status: TaskStatusEnum) {
  return {
    data: {
      updateTask: {
        __typename: 'TaskType',
        id: 'task-1',
        summary: 'Call the client',
        description: '',
        status,
        updatedAt: '2026-11-30T12:00:00.000Z',
      },
    },
  };
}

/** Renders the edit sheet the header opens, so its form can be submitted. */
async function openForm() {
  const view = await render(<TaskHeader task={task} id="task-1" />);

  await fireEvent.press(view.getByText('edit'));

  const close = vi.fn();
  const content = await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close }),
  );

  return { close, content };
}

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  mocks.showSnackbar.mockReset();
  mocks.showModalScreen.mockReset();
  mocks.updateTask.mockReset();
  mocks.formValues = {
    summary: 'Call the client',
    description: '',
    status: TaskStatusEnum.ToDo,
    teamId: null,
    assigneeId: null,
  };
});

it('reports the edit form opening without a creation journey', async () => {
  const view = await render(<TaskHeader task={task} id="task-1" />);

  await fireEvent.press(view.getByText('edit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskFormOpened,
    { mode: 'edit', source: TaskUpdateSource.TaskForm },
  );
  expect(mocks.showModalScreen).toHaveBeenCalled();
});

/** Every capture of `event`, so a one-argument call can be asserted exactly. */
function captures(event: string) {
  return mocks.captureAnalytics.mock.calls.filter(([name]) => name === event);
}

it('reports a content edit without calling it a transition', async () => {
  mocks.formValues = { ...mocks.formValues, description: 'Left a voicemail' };
  mocks.updateTask.mockResolvedValue(confirmedUpdate(TaskStatusEnum.ToDo));

  const { close, content } = await openForm();

  await fireEvent.press(content.getByText('submit task form'));

  expect(captures(AnalyticsEvent.TaskUpdated)).toEqual([
    [AnalyticsEvent.TaskUpdated, { source: TaskUpdateSource.TaskForm }],
  ]);
  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toEqual([]);
  expect(close).toHaveBeenCalled();
});

it('reports a status change without calling it an edit', async () => {
  mocks.formValues = { ...mocks.formValues, status: TaskStatusEnum.Completed };
  mocks.updateTask.mockResolvedValue(confirmedUpdate(TaskStatusEnum.Completed));

  const { content } = await openForm();

  await fireEvent.press(content.getByText('submit task form'));

  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toEqual([
    [
      AnalyticsEvent.TaskStatusUpdated,
      {
        from: 'to_do',
        to: 'completed',
        source: TaskStatusUpdateSource.TaskForm,
      },
    ],
  ]);
  expect(captures(AnalyticsEvent.TaskUpdated)).toEqual([]);
});

it('reports both when the save changes content and status', async () => {
  mocks.formValues = {
    ...mocks.formValues,
    description: 'Left a voicemail',
    status: TaskStatusEnum.InProgress,
  };
  mocks.updateTask.mockResolvedValue(
    confirmedUpdate(TaskStatusEnum.InProgress),
  );

  const { content } = await openForm();

  await fireEvent.press(content.getByText('submit task form'));

  expect(captures(AnalyticsEvent.TaskUpdated)).toHaveLength(1);
  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toHaveLength(1);
});

it('reports nothing when the save changes nothing', async () => {
  mocks.updateTask.mockResolvedValue(confirmedUpdate(TaskStatusEnum.ToDo));

  const { content } = await openForm();

  await fireEvent.press(content.getByText('submit task form'));

  expect(captures(AnalyticsEvent.TaskUpdated)).toEqual([]);
  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toEqual([]);
});

it('reports neither event when the edit is refused', async () => {
  mocks.updateTask.mockResolvedValue({
    data: {
      updateTask: {
        __typename: 'OperationInfo',
        messages: [{ field: null, message: 'Not allowed' }],
      },
    },
  });

  const { close, content } = await openForm();

  await fireEvent.press(content.getByText('submit task form'));

  expect(captures(AnalyticsEvent.TaskUpdated)).toEqual([]);
  expect(captures(AnalyticsEvent.TaskStatusUpdated)).toEqual([]);
  expect(mocks.showSnackbar).toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});
