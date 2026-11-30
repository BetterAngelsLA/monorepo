/**
 * The client profile's Locations tab.
 *
 * Tapping a map marker opens a sheet of the interactions at that point. Those
 * cards are a third way into an interaction detail — the two list screens are
 * the others — so they report the surface the same way.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { AnalyticsEvent, InteractionAccessSource } from '../../../analytics';
import { InteractionLocationsModal } from './InteractionLocationsModal';

const mocks = vi.hoisted(() => ({ captureAnalytics: vi.fn() }));

vi.mock('../../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../../analytics')>(
      '../../../analytics',
    );

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('../../../state', () => ({
  useClientInteractionsMapState: () => [
    {
      selectedInteractions: [
        {
          id: 'note-1',
          purpose: 'Something',
          location: { address: { street: '1 Main St' } },
        },
      ],
    },
  ],
}));

vi.mock('../../../ui-components', () => ({
  NoteCard: ({ onPress }: { onPress?: () => void }) => (
    <Text onPress={onPress}>interaction card</Text>
  ),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  BottomSheetPanel: ({ children }: { children?: ReactNode }) => <>{children}</>,
  TextBold: () => null,
  TextRegular: () => null,
}));

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
});

it('reports the locations tab as the source', async () => {
  const view = await render(<InteractionLocationsModal />);

  await fireEvent.press(view.getByText('interaction card'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionOpened,
    { source: InteractionAccessSource.ClientProfileLocationsTab },
  );
});
