/**
 * The global add sheet's interaction row.
 *
 * The row starts the blue-plus journey and must carry its flow id and the tab
 * it was opened from to the client picker. `getParams` is called after
 * `onSelect`, so this also proves the id reaches the route rather than the stale
 * value from render.
 */
import { act, render } from '@testing-library/react-native';
import {
  AnalyticsEvent,
  InteractionCreationSource,
  InteractionOriginScreen,
} from '../analytics';
import MainPlusModal from './MainPlusModal';

const mocks = vi.hoisted(() => ({
  actions: [] as Array<{
    testId?: string;
    onSelect?: () => void;
    getParams?: () => Record<string, string>;
  }>,
  captureAnalytics: vi.fn(),
}));

vi.mock('./MainModal', () => ({
  MainModal: (props: { actions: typeof mocks.actions }) => {
    mocks.actions = props.actions;

    return null;
  },
}));

// The barrel is the specifier the component imports; mocking the resolved
// index as well keeps the interception stable across the directory alias.
vi.mock('./MainModal/index', () => ({
  MainModal: (props: { actions: typeof mocks.actions }) => {
    mocks.actions = props.actions;

    return null;
  },
}));

vi.mock('../hooks', () => ({
  useUser: () => ({ user: { isHmisUser: false } }),
}));

vi.mock('../shelter/useOpenShelterSearch', () => ({
  useShelterHomeUrl: () => null,
}));

vi.mock('../analytics/flowId', () => ({
  createFlowId: () => '018f4c0e-0000-7000-8000-000000000010',
}));

vi.mock('../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../analytics')>('../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

beforeEach(() => {
  mocks.actions = [];
  mocks.captureAnalytics.mockReset();
});

it('starts the blue-plus journey with a flow id and its origin tab', async () => {
  await render(
    <MainPlusModal
      closeModal={() => undefined}
      isModalVisible
      originScreen={InteractionOriginScreen.Interactions}
    />,
  );

  const action = mocks.actions.find(
    (candidate) => candidate.testId === 'add-interaction-btn',
  );

  expect(action).toBeDefined();

  await act(async () => action?.onSelect?.());

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionCreationStarted,
    {
      source: InteractionCreationSource.BluePlus,
      flow_id: '018f4c0e-0000-7000-8000-000000000010',
      origin_screen: InteractionOriginScreen.Interactions,
    },
  );

  expect(action?.getParams?.()).toEqual({
    createInteraction: 'true',
    interactionFlowId: '018f4c0e-0000-7000-8000-000000000010',
    interactionOriginScreen: InteractionOriginScreen.Interactions,
  });
});
