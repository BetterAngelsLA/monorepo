import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { AnalyticsEvent } from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import type { TaskQuery } from './__generated__/Task.generated';
import TaskHeader from './TaskHeader';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  showSnackbar: vi.fn(),
  showModalScreen: vi.fn(),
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
  useMutation: () => [vi.fn()],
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
  TaskForm: () => null,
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

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  mocks.showSnackbar.mockReset();
  mocks.showModalScreen.mockReset();
});

it('reports the edit form opening without a creation journey', async () => {
  const view = await render(<TaskHeader task={task} id="task-1" />);

  await fireEvent.press(view.getByText('edit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskFormOpened,
    { mode: 'edit' },
  );
  expect(mocks.showModalScreen).toHaveBeenCalled();
});
