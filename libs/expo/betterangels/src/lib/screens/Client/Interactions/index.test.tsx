import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { AnalyticsEvent, InteractionAccessSource } from '../../../analytics';
import { NoteType } from '../../../apollo';
import Interactions from './index';

const mocks = vi.hoisted(() => ({ captureAnalytics: vi.fn() }));

const note = { id: 'note-1' } as unknown as NoteType;

vi.mock('../../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../../analytics')>(
      '../../../analytics',
    );

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('../../../ui-components', () => ({
  CreateClientInteractionBtn: () => null,
  InteractionList: ({
    renderItem,
  }: {
    renderItem: (n: NoteType) => ReactNode;
  }) => <>{renderItem(note)}</>,
  NoteCard: ({ onPress }: { onPress?: () => void }) => (
    <Text onPress={onPress}>interaction card</Text>
  ),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  SearchBar: () => null,
  TextRegular: () => null,
}));

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
});

it('reports the client profile interactions tab as the source', async () => {
  const view = await render(
    <Interactions
      client={
        {
          clientProfile: { id: 'client-1' },
        } as never
      }
    />,
  );

  await fireEvent.press(view.getByText('interaction card'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionViewed,
    { source: InteractionAccessSource.ClientProfileInteractionsTab },
  );
});
