/**
 * The sheet's name has to reach the route.
 *
 * The screen tracker reads it from the route params; if this stops pushing it,
 * every sheet silently collapses back into one opaque `modal` screen and
 * nothing else fails.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ModalName } from '../../analytics/events';
import { ModalScreenProvider } from './ModalScreenProvider';
import { useModalScreen } from './useModalScreen';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  dismiss: vi.fn(),
}));

vi.mock('expo-router', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: mocks.push, dismiss: mocks.dismiss }),
}));

function Probe() {
  const { showModalScreen } = useModalScreen();

  return (
    <Text
      onPress={() =>
        showModalScreen({
          name: ModalName.FiltersTeams,
          renderContent: () => null,
        })
      }
    >
      open sheet
    </Text>
  );
}

beforeEach(() => {
  mocks.push.mockReset();
});

it('carries the sheet name on the route it opens', async () => {
  const view = await render(
    <ModalScreenProvider>
      <Probe />
    </ModalScreenProvider>,
  );

  await fireEvent.press(view.getByText('open sheet'));

  expect(mocks.push).toHaveBeenCalledWith({
    pathname: '/modal-screen',
    params: { name: ModalName.FiltersTeams },
  });
});
