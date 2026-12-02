import {
  AnalyticsEvent,
  FormMode,
  InteractionCreationSource,
  InteractionOriginScreen,
} from '../../analytics';
import { openInteractionForm } from './openInteractionForm';

const FLOW_ID = '018f4c0e-0000-7000-8000-000000000001';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  createFlowId: vi.fn(),
  navigate: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('expo-router', () => ({
  router: { navigate: mocks.navigate, replace: mocks.replace },
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return {
    ...actual,
    captureAnalytics: mocks.captureAnalytics,
    createFlowId: mocks.createFlowId,
  };
});

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  mocks.navigate.mockReset();
  mocks.replace.mockReset();
  mocks.createFlowId.mockReset();
  mocks.createFlowId.mockReturnValue(FLOW_ID);
});

it('records the form opening and the route contract in one place', () => {
  openInteractionForm({
    clientProfileId: 'client-1',
    source: InteractionCreationSource.ClientSummary,
    teamId: 'team-1',
    arrivedFrom: '/client/client-1',
  });

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormOpened,
    {
      source: InteractionCreationSource.ClientSummary,
      flow_id: FLOW_ID,
      mode: FormMode.Create,
    },
  );
  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/note/create',
    params: {
      clientProfileId: 'client-1',
      interactionFlowId: FLOW_ID,
      interactionSource: InteractionCreationSource.ClientSummary,
      teamId: 'team-1',
      arrivedFrom: '/client/client-1',
    },
  });
});

it('reuses a supplied journey id and records its origin', () => {
  const flowId = '018f4c0e-0000-7000-8000-000000000002';

  openInteractionForm({
    clientProfileId: 'client-1',
    source: InteractionCreationSource.BluePlus,
    flowId,
    originScreen: InteractionOriginScreen.Interactions,
  });

  expect(mocks.createFlowId).not.toHaveBeenCalled();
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
    params: expect.objectContaining({
      interactionFlowId: flowId,
      interactionOriginScreen: InteractionOriginScreen.Interactions,
    }),
  });
});

it('ignores a hand-edited id and mints one instead', () => {
  openInteractionForm({
    clientProfileId: 'client-1',
    source: InteractionCreationSource.ClientCardMenu,
    flowId: 'some-client-name',
  });

  expect(mocks.createFlowId).toHaveBeenCalledTimes(1);
  expect(mocks.navigate).toHaveBeenCalledWith({
    pathname: '/note/create',
    params: expect.objectContaining({ interactionFlowId: FLOW_ID }),
  });
});

it('replaces instead of pushing when the sheet replaces itself', () => {
  openInteractionForm({
    clientProfileId: 'client-1',
    source: InteractionCreationSource.ClientSummary,
    replace: true,
  });

  expect(mocks.replace).toHaveBeenCalledTimes(1);
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it('runs the selection hook before navigating', () => {
  const order: string[] = [];
  mocks.navigate.mockImplementation(() => order.push('navigate'));

  openInteractionForm({
    clientProfileId: 'client-1',
    source: InteractionCreationSource.BluePlus,
    onSelect: () => order.push('onSelect'),
  });

  // The picker clears its route param through this hook; after the push that
  // route is the form, which still needs the id.
  expect(order).toEqual(['onSelect', 'navigate']);
});
