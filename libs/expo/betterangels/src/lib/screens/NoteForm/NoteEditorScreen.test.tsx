/**
 * The interaction funnel's completion end.
 *
 * `interaction_created` is the only event that says an interaction reached the
 * server, and it is gated on the flow params the entry point supplied — so the
 * success path, the refusal path and the missing-params path are all worth
 * pinning down.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { InteractionCreationSource } from '../../analytics';
import { AnalyticsEvent } from '../../analytics';
import NoteEditorScreen from './NoteEditorScreen';

const mocks = vi.hoisted(() => ({
  createNote: vi.fn(),
  refetchQueries: vi.fn(),
  captureAnalytics: vi.fn(),
  showSnackbar: vi.fn(),
  replace: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mocks.replace,
    navigate: mocks.navigate,
    back: vi.fn(),
    dismissTo: vi.fn(),
  }),
  useNavigation: () => ({ setOptions: vi.fn() }),
}));

vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: undefined, loading: false }),
  useMutation: () => [mocks.createNote],
  useApolloClient: () => ({ refetchQueries: mocks.refetchQueries }),
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('../../hooks', () => ({
  useActiveOrgId: () => 'org-1',
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../state', () => ({ useUserTeamPreference: () => [undefined] }));

vi.mock('../../navigation', () => ({
  HeaderSlot: ({ children }: { children?: unknown }) => <>{children}</>,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  DiscardModal: () => null,
  TextButton: () => null,
}));

vi.mock('./NoteForm', () => ({
  default: ({
    onSaveDraft,
    onSubmit,
  }: {
    onSaveDraft: () => void;
    onSubmit: () => void;
  }) => (
    <>
      <Text onPress={onSubmit}>submit</Text>
      <Text onPress={onSaveDraft}>save draft</Text>
    </>
  ),
}));

const created = { data: { createNote: { id: 'note-1' } } };

function renderScreen(props: { interactionFlowId?: string } = {}) {
  return render(
    <NoteEditorScreen
      mode="create"
      clientProfileId="client-1"
      interactionFlowId={props.interactionFlowId ?? 'flow-1'}
      interactionSource={InteractionCreationSource.BluePlus}
    />,
  );
}

beforeEach(() => {
  mocks.createNote.mockReset();
  mocks.refetchQueries.mockReset();
  mocks.captureAnalytics.mockReset();
  mocks.showSnackbar.mockReset();
  mocks.createNote.mockResolvedValue(created);
});

it('reports a submitted interaction once it exists', async () => {
  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionCreated,
    {
      source: InteractionCreationSource.BluePlus,
      flow_id: 'flow-1',
      submitted: true,
    },
  );
});

it('reports "save for later" as not submitted', async () => {
  const view = await renderScreen();

  await fireEvent.press(view.getByText('save draft'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionCreated,
    {
      source: InteractionCreationSource.BluePlus,
      flow_id: 'flow-1',
      submitted: false,
    },
  );
});

it('does not report a refused create', async () => {
  mocks.createNote.mockResolvedValue({
    data: { createNote: { __typename: 'OperationInfo', messages: [] } },
  });
  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
  expect(mocks.showSnackbar).toHaveBeenCalled();
});

it('stays quiet when the entry point supplied no flow id', async () => {
  // A deep link into the form has no journey to join; the record still exists,
  // but there is nothing to attribute it to.
  const view = await render(
    <NoteEditorScreen
      mode="create"
      clientProfileId="client-1"
      interactionSource={InteractionCreationSource.BluePlus}
    />,
  );

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});
