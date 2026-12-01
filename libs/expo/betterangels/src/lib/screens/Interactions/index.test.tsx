import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { AnalyticsEvent, InteractionAccessSource } from '../../analytics';
import { NoteType } from '../../apollo';
import Interactions from './index';

const mocks = vi.hoisted(() => ({ captureAnalytics: vi.fn() }));

const note = { id: 'note-1' } as unknown as NoteType;

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('../../providers/user/UserProvider', () => ({
  useUser: () => ({ user: { id: 'user-1' } }),
}));

vi.mock('../../ui-components', () => ({
  Header: () => null,
  HorizontalContainer: ({ children }: { children?: ReactNode }) => (
    <>{children}</>
  ),
  InteractionList: ({
    renderItem,
  }: {
    renderItem: (n: NoteType) => ReactNode;
  }) => <>{renderItem(note)}</>,
  ModelFilters: () => null,
  NoteCard: ({ onPress }: { onPress?: () => void }) => (
    <Text onPress={onPress}>interaction card</Text>
  ),
  SortButton: () => null,
  toModelFilterValues: () => ({}),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  SearchBar: () => null,
  TextMedium: () => null,
}));

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
});

it('reports the interactions screen as the source', async () => {
  const view = await render(<Interactions Logo={() => null} />);

  await fireEvent.press(view.getByText('interaction card'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionViewed,
    { source: InteractionAccessSource.InteractionsScreen },
  );
});
