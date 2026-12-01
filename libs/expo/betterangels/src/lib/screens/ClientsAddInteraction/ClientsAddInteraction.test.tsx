/**
 * The blue-plus client picker.
 *
 * The picker is opened with the flow id the add sheet already started, and it
 * is the surface that has to retire it: the picker lives on a route that stays
 * mounted under the interaction form, so without a consume a worker who goes
 * back and picks a second client would send `interaction_created` twice for one
 * journey.
 *
 * The button's own behaviour is covered by `CreateClientInteractionBtn.test`;
 * this asserts the contract between the two — which id it hands over, whether
 * the pick counts as the sheet's second step or as a journey of its own, and
 * that consuming the id leaves the origin tab alone.
 */
import { render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { InteractionOriginScreen } from '../../analytics';
import { ClientsAddInteraction } from './ClientsAddInteraction';

const FLOW_ID = '018f4c0e-0000-7000-8000-000000000001';

type TButtonProps = {
  clientProfileId: string;
  flowId?: string;
  originScreen?: InteractionOriginScreen;
  stage?: 'start' | 'client_selected';
  onSelect?: () => void;
};

const mocks = vi.hoisted(() => ({
  setParams: vi.fn(),
  button: undefined as
    | {
        clientProfileId: string;
        flowId?: string;
        originScreen?: InteractionOriginScreen;
        stage?: 'start' | 'client_selected';
        onSelect?: () => void;
      }
    | undefined,
}));

vi.mock('expo-router', () => ({ router: { setParams: mocks.setParams } }));

vi.mock('../../ui-components', () => ({
  ClientCard: () => null,
  ClientProfileList: ({
    renderItem,
  }: {
    renderItem: (client: { id: string }) => ReactNode;
  }) => <>{renderItem({ id: 'client-1' })}</>,
  CreateClientInteractionBtn: (props: TButtonProps) => {
    mocks.button = props;

    return null;
  },
  Header: () => null,
  HorizontalContainer: ({ children }: { children?: ReactNode }) => (
    <>{children}</>
  ),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  SearchBar: () => null,
  TextBold: () => null,
}));

beforeEach(() => {
  mocks.setParams.mockReset();
  mocks.button = undefined;
});

function renderPicker(flowId?: string) {
  return render(
    <ClientsAddInteraction
      Logo={() => null}
      interactionFlowId={flowId}
      interactionOriginScreen={InteractionOriginScreen.Interactions}
    />,
  );
}

it('hands the sheet journey to the first pick as its second step', async () => {
  await renderPicker(FLOW_ID);

  expect(mocks.button?.clientProfileId).toBe('client-1');
  expect(mocks.button?.flowId).toBe(FLOW_ID);
  expect(mocks.button?.stage).toBe('client_selected');
  // The origin tab rides on its own param and must survive the consume.
  expect(mocks.button?.originScreen).toBe(InteractionOriginScreen.Interactions);
});

it('retires the journey id when a client is chosen', async () => {
  await renderPicker(FLOW_ID);

  mocks.button?.onSelect?.();

  // `setParams` runs while the picker is still the focused route, so the id is
  // removed from the picker rather than from the form that still needs it.
  expect(mocks.setParams).toHaveBeenCalledTimes(1);
  expect(mocks.setParams).toHaveBeenCalledWith({
    interactionFlowId: undefined,
  });
});

it('treats a later pick as a journey of its own', async () => {
  const view = await renderPicker(FLOW_ID);

  mocks.button?.onSelect?.();

  // What the route looks like once the param is cleared: no id, so the button
  // starts a fresh journey instead of reusing a completed one.
  await view.rerender(
    <ClientsAddInteraction
      Logo={() => null}
      interactionOriginScreen={InteractionOriginScreen.Interactions}
    />,
  );

  expect(mocks.button?.flowId).toBeUndefined();
  expect(mocks.button?.stage).toBe('start');
  // Nothing left to retire, so no second clear.
  expect(mocks.button?.onSelect).toBeUndefined();
  expect(mocks.button?.originScreen).toBe(InteractionOriginScreen.Interactions);
});

it('ignores an id a hand-edited URL put on the picker', async () => {
  await renderPicker('some-client-name');

  expect(mocks.button?.flowId).toBeUndefined();
  expect(mocks.button?.stage).toBe('start');
  expect(mocks.button?.onSelect).toBeUndefined();
});
