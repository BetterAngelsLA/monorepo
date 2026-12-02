/**
 * The client-profile interactions tab's "add" control, the card menu's, and the
 * blue-plus picker's pick.
 *
 * `source` is what distinguishes these entry points, so it travels with the
 * button rather than being guessed at the destination; the flow id rides along
 * so the form can join its completion to the start.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import {
  AnalyticsEvent,
  InteractionCreationSource,
  FormMode,
  InteractionOriginScreen,
} from '../../analytics';
import { CreateClientInteractionBtn } from './CreateClientInteractionBtn';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  captureAnalytics: vi.fn(),
  teamPreference: undefined as string | undefined,
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mocks.navigate }),
}));

vi.mock('../../state', () => ({
  useUserTeamPreference: () => [mocks.teamPreference],
}));

vi.mock('../../analytics/flowId', () => ({
  createFlowId: () => '018f4c0e-0000-7000-8000-000000000001',
}));

vi.mock('@monorepo/expo/shared/icons', () => ({ PlusIcon: () => null }));

// The real barrel pulls in the PDF viewer's native module; this component only
// reaches `IconButton`, so stub the barrel rather than the whole dependency.
vi.mock('@monorepo/expo/shared/ui-components', () => ({
  IconButton: ({
    children,
    onPress,
  }: {
    children: ReactNode;
    onPress: () => void;
  }) => <Text onPress={onPress}>{children}</Text>,
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

beforeEach(() => {
  mocks.navigate.mockReset();
  mocks.captureAnalytics.mockReset();
  mocks.teamPreference = undefined;
});

it('records the creation start and carries the flow to the form', async () => {
  const { getByText } = await render(
    <CreateClientInteractionBtn
      clientProfileId="client-1"
      source={InteractionCreationSource.ClientProfileInteractionsTab}
    >
      <Text>start interaction</Text>
    </CreateClientInteractionBtn>,
  );

  await fireEvent.press(getByText('start interaction'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormOpened,
    {
      source: InteractionCreationSource.ClientProfileInteractionsTab,
      flow_id: '018f4c0e-0000-7000-8000-000000000001',
      mode: FormMode.Create,
    },
  );
  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/note/create',
    params: {
      clientProfileId: 'client-1',
      interactionFlowId: '018f4c0e-0000-7000-8000-000000000001',
      interactionSource: InteractionCreationSource.ClientProfileInteractionsTab,
    },
  });
});

it('records the blue-plus pick as the form opening', async () => {
  const flowId = '018f4c0e-0000-7000-8000-000000000002';
  const onSelect = vi.fn();

  const { getByText } = await render(
    <CreateClientInteractionBtn
      clientProfileId="client-1"
      source={InteractionCreationSource.BluePlus}
      flowId={flowId}
      originScreen={InteractionOriginScreen.Interactions}
      onSelect={onSelect}
    >
      <Text>select client</Text>
    </CreateClientInteractionBtn>,
  );

  await fireEvent.press(getByText('select client'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormOpened,
    {
      source: InteractionCreationSource.BluePlus,
      flow_id: flowId,
      mode: FormMode.Create,
      origin_screen: InteractionOriginScreen.Interactions,
    },
  );
  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/note/create',
    params: {
      clientProfileId: 'client-1',
      interactionFlowId: flowId,
      interactionSource: InteractionCreationSource.BluePlus,
      interactionOriginScreen: InteractionOriginScreen.Interactions,
    },
  });

  // The picker retires its id through this hook, and `router.setParams` acts on
  // the focused route — so it has to run before the push, or the id is stripped
  // from the interaction form that still needs it.
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.navigate.mock.invocationCallOrder[0],
  );
});

it('navigates without an onSelect hook', async () => {
  const { getByText } = await render(
    <CreateClientInteractionBtn
      clientProfileId="client-1"
      source={InteractionCreationSource.ClientProfileInteractionsTab}
    >
      <Text>start interaction</Text>
    </CreateClientInteractionBtn>,
  );

  // A control whose caller has nothing to retire must still work: `onSelect` is
  // optional, the surface it reports on is not.
  await fireEvent.press(getByText('start interaction'));

  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/note/create',
    params: {
      clientProfileId: 'client-1',
      interactionFlowId: '018f4c0e-0000-7000-8000-000000000001',
      interactionSource: InteractionCreationSource.ClientProfileInteractionsTab,
    },
  });
});
