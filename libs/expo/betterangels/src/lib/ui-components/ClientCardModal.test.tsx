/**
 * The client card's overflow menu.
 *
 * Its "Add Interaction" row is the one creation entry point whose source cannot
 * be inferred from a route — it is the only thing that distinguishes it from a
 * client-profile tab, and without it the button sends no flow id and the form
 * emits no `interaction_created` at all. So the assertion is on the props the
 * row is built with, not on the button's own behaviour (covered by
 * `CreateClientInteractionBtn.test.tsx`).
 */
import { render } from '@testing-library/react-native';
import { ReactElement } from 'react';
import { InteractionCreationSource } from '../analytics';
import { ClientProfilesQuery } from './ClientProfileList/__generated__/ClientProfiles.generated';
import ClientCardModal from './ClientCardModal';

const mocks = vi.hoisted(() => ({
  actions: undefined as unknown[] | undefined,
}));

vi.mock('./MainModal', () => ({
  MainModal: ({ actions }: { actions: unknown[] }) => {
    mocks.actions = actions;

    return null;
  },
  MainModalActionBtnBody: () => null,
}));

vi.mock('./CreateClientInteraction', () => ({
  CreateClientInteractionBtn: () => null,
}));

const client = {
  id: 'client-1',
} as unknown as ClientProfilesQuery['clientProfiles']['results'][number];

type TCreateInteractionProps = {
  clientProfileId?: string;
  source?: InteractionCreationSource;
  flowId?: string;
  originScreen?: string;
  stage?: string;
};

beforeEach(() => {
  mocks.actions = undefined;
});

it('starts the journey with a source of its own', async () => {
  await render(
    <ClientCardModal
      isModalVisible
      closeModal={vi.fn()}
      clientProfile={client}
    />,
  );

  const addInteraction = mocks.actions?.[0] as
    | ReactElement<TCreateInteractionProps>
    | undefined;

  expect(addInteraction?.props.clientProfileId).toBe('client-1');
  // Without a source the button passes no flow id, and the form never emits
  // `interaction_created` — the interaction exists but no funnel sees it.
  expect(addInteraction?.props.source).toBe(
    InteractionCreationSource.ClientCardMenu,
  );
  // A journey of its own: no upstream flow id, and not the blue plus's second
  // step, which would otherwise look like a client was chosen for it.
  expect(addInteraction?.props.flowId).toBeUndefined();
  expect(addInteraction?.props.stage).toBeUndefined();
  // `origin_screen` describes which tab the blue plus was pressed from.
  expect(addInteraction?.props.originScreen).toBeUndefined();
});
