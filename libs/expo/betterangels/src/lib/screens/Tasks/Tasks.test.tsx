import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { AnalyticsEvent, TaskAccessSource } from '../../analytics';
import Tasks from './index';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  navigate: vi.fn(),
  task: { id: 'task-1', summary: 'Call the client' },
}));

vi.mock('expo-router', () => ({
  router: { navigate: mocks.navigate },
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  SearchBar: () => null,
}));

vi.mock('../../hooks', () => ({
  useUser: () => ({ user: { isHmisUser: false } }),
}));

vi.mock('../../hmisDirect/hooks', () => ({
  useHmisClients: () => new Map(),
}));

vi.mock('../../state', () => ({
  useUserTeamPreference: () => [undefined],
}));

vi.mock('../../ui-components', () => ({
  ModelFilters: () => null,
  SortButton: () => null,
  TaskCard: ({ onPress }: { onPress: (task: unknown) => void }) => (
    <Text onPress={() => onPress(mocks.task)}>task</Text>
  ),
  TaskList: ({ renderItem }: { renderItem: (task: unknown) => ReactNode }) => (
    <>{renderItem(mocks.task)}</>
  ),
  TaskListHeader: () => null,
  toModelFilterValues: () => ({}),
}));

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  mocks.navigate.mockReset();
});

it('reports a task opened from the tasks screen', async () => {
  const view = await render(<Tasks />);

  await fireEvent.press(view.getByText('task'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskViewed,
    { source: TaskAccessSource.TasksScreen },
  );

  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/task/task-1',
    params: { arrivedFrom: '/tasks' },
  });
});
