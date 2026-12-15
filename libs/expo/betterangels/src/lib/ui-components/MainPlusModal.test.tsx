/**
 * The global add sheet's interaction row.
 *
 * The row starts the blue-plus journey and must carry its flow id and the tab
 * it was opened from to the client picker. `beforeAction` records the press; the
 * params on the same action are what reach the picker.
 */
import { act, render } from '@testing-library/react-native';
import {
  AnalyticsEvent,
  InteractionCreationSource,
  InteractionOriginScreen,
} from '../analytics';
import MainPlusModal from './MainPlusModal';

const mocks = vi.hoisted(() => ({
  segments: ['(tabs)'] as string[],
  actions: [] as Array<{
    testId?: string;
    beforeAction?: () => void;
    params?: Record<string, string>;
  }>,
  captureAnalytics: vi.fn(),
  shelterUrl: null as string | null,
  findShelterEnabled: false,
}));

vi.mock('expo-router', () => ({ useSegments: () => mocks.segments }));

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
  useShelterHomeUrl: () => mocks.shelterUrl,
}));

vi.mock('@monorepo/react/shared', () => ({
  useFeatureFlagActive: (name: string) =>
    name === 'ffClientFindShelterButton' ? mocks.findShelterEnabled : false,
}));

vi.mock('../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../analytics')>('../analytics');

  return {
    ...actual,
    captureAnalytics: mocks.captureAnalytics,
    createFlowId: () => '018f4c0e-0000-7000-8000-000000000010',
  };
});

beforeEach(() => {
  mocks.actions = [];
  mocks.segments = ['(tabs)'];
  mocks.captureAnalytics.mockReset();
  mocks.shelterUrl = null;
  mocks.findShelterEnabled = false;
});

it('starts the blue-plus journey with a flow id and its origin tab', async () => {
  mocks.segments = ['(tabs)', 'interactions'];

  await render(<MainPlusModal closeModal={() => undefined} isModalVisible />);

  const action = mocks.actions.find(
    (candidate) => candidate.testId === 'add-interaction-btn',
  );

  expect(action).toBeDefined();

  await act(async () => action?.beforeAction?.());

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionAddPressed,
    {
      source: InteractionCreationSource.BluePlus,
      flow_id: '018f4c0e-0000-7000-8000-000000000010',
      origin_screen: InteractionOriginScreen.Interactions,
    },
  );

  expect(action?.params).toEqual({
    createInteraction: 'true',
    interactionFlowId: '018f4c0e-0000-7000-8000-000000000010',
    interactionOriginScreen: InteractionOriginScreen.Interactions,
  });
});

it('hides the Find shelter entry while the shelter rollout flag is off', async () => {
  mocks.shelterUrl = 'https://shelter.betterangels.la';
  mocks.findShelterEnabled = false;

  await render(<MainPlusModal closeModal={() => undefined} isModalVisible />);

  expect(
    mocks.actions.find((candidate) => candidate.testId === 'find-shelter-btn'),
  ).toBeUndefined();
});

it('shows the Find shelter entry when the flag is on and a handoff url exists', async () => {
  mocks.shelterUrl = 'https://shelter.betterangels.la';
  mocks.findShelterEnabled = true;

  await render(<MainPlusModal closeModal={() => undefined} isModalVisible />);

  expect(
    mocks.actions.find((candidate) => candidate.testId === 'find-shelter-btn'),
  ).toBeDefined();
});
