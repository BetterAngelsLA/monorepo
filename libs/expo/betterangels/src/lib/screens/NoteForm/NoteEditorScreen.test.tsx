/**
 * The interaction funnel's completion end.
 *
 * `interaction_created` is the only event that says an interaction reached the
 * server, and it is gated on the flow params the entry point supplied — so the
 * success path, the refusal path and the missing-params path are all worth
 * pinning down.
 */
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import {
  AnalyticsEvent,
  InteractionCreationSource,
  TaskCreationSource,
  TaskStatusUpdateSource,
  TaskUpdateSource,
} from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import NoteEditorScreen from './NoteEditorScreen';

const mocks = vi.hoisted(() => ({
  createNote: vi.fn(),
  refetchQueries: vi.fn(),
  captureAnalytics: vi.fn(),
  showSnackbar: vi.fn(),
  replace: vi.fn(),
  navigate: vi.fn(),
  setOptions: vi.fn(),
  submit: undefined as (() => void) | undefined,
  formSetValue: undefined as
    | ((name: string, value: unknown, options?: unknown) => void)
    | undefined,
  noteData: undefined as { note: unknown } | undefined,
  activeOrgId: 'org-1' as string | null,
  validatedTeamPreference: {
    teamId: null as string | null,
    isResolved: true,
  },
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mocks.replace,
    navigate: mocks.navigate,
    back: vi.fn(),
    dismissTo: vi.fn(),
  }),
  useNavigation: () => ({ setOptions: mocks.setOptions }),
}));

vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({ data: mocks.noteData, loading: false }),
  useMutation: () => [mocks.createNote],
  useApolloClient: () => ({ refetchQueries: mocks.refetchQueries }),
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return { ...actual, captureAnalytics: mocks.captureAnalytics };
});

vi.mock('../../hooks', () => ({
  useActiveOrgId: () => mocks.activeOrgId,
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../state', () => ({
  useValidatedTeamPreference: () => mocks.validatedTeamPreference,
}));

vi.mock('../../navigation', () => ({
  HeaderSlot: ({ children }: { children?: unknown }) => <>{children}</>,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  DiscardModal: ({ onDiscard }: { onDiscard?: () => void }) => (
    <Text onPress={onDiscard}>discard</Text>
  ),
  TextButton: () => null,
}));

vi.mock('./NoteForm', () => ({
  default: ({
    onSaveDraft,
    onSubmit,
    onCancel,
    setValue,
  }: {
    onSaveDraft: () => void;
    onSubmit: () => void;
    onCancel: () => void;
    setValue: (name: string, value: unknown, options?: unknown) => void;
  }) => {
    mocks.submit = onSubmit;
    mocks.formSetValue = setValue;

    return (
      <>
        <Text onPress={onSubmit}>submit</Text>
        <Text onPress={onSaveDraft}>save draft</Text>
        <Text onPress={onCancel}>cancel</Text>
      </>
    );
  },
}));

const created = { data: { createNote: { id: 'note-1' } } };

/** A valid id, so the fixture is one the route guard would actually forward. */
const FLOW_ID = '018f4c0e-0000-7000-8000-000000000001';

const noteFixture = {
  id: 'note-1',
  isSubmitted: false,
  purpose: null,
  interactedAt: null,
  team: null,
  publicDetails: '',
  location: null,
  providedServices: [],
  requestedServices: [],
  tasks: [],
  clientProfile: { id: 'client-1' },
};

const draftTask = (summary: string, taskFlowId?: string) => ({
  id: `temp-${summary}`,
  summary,
  description: '',
  status: TaskStatusEnum.ToDo,
  teamId: null,
  assigneeId: null,
  taskFlowId,
});

/** The persisted task the form loads, as the note query returns it. */
const persistedTask = {
  id: 'task-1',
  summary: 'Call the client',
  description: '',
  status: TaskStatusEnum.ToDo,
  team: null,
  assignee: null,
};

/** The same task as the form holds it, after an edit. */
const editedTask = (overrides: Record<string, unknown> = {}) => ({
  id: 'task-1',
  summary: 'Call the client',
  description: '',
  status: TaskStatusEnum.ToDo,
  teamId: null,
  assigneeId: null,
  ...overrides,
});

const noteWithTask = {
  ...noteFixture,
  tasks: [persistedTask],
};

function screenElement(props: { interactionFlowId?: string } = {}) {
  return (
    <NoteEditorScreen
      mode="create"
      clientProfileId="client-1"
      interactionFlowId={props.interactionFlowId ?? FLOW_ID}
      interactionSource={InteractionCreationSource.BluePlus}
    />
  );
}

function renderScreen(props: { interactionFlowId?: string } = {}) {
  return render(screenElement(props));
}

async function seedTasks(tasks: unknown[]) {
  await act(async () => {
    mocks.formSetValue?.('tasks', tasks, { shouldDirty: true });
  });
}

beforeEach(() => {
  mocks.createNote.mockReset();
  mocks.refetchQueries.mockReset();
  mocks.captureAnalytics.mockReset();
  mocks.showSnackbar.mockReset();
  mocks.setOptions.mockReset();
  mocks.noteData = undefined;
  mocks.formSetValue = undefined;
  mocks.activeOrgId = 'org-1';
  mocks.validatedTeamPreference = {
    teamId: null,
    isResolved: true,
  };
  mocks.createNote.mockResolvedValue(created);
});

it('reports a submitted interaction once it exists', async () => {
  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionCreated,
    {
      source: InteractionCreationSource.BluePlus,
      flow_id: FLOW_ID,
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
      flow_id: FLOW_ID,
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

it("seeds the form with the active organization's validated team", async () => {
  mocks.validatedTeamPreference = { teamId: 'team-1', isResolved: true };

  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.createNote).toHaveBeenCalledWith({
    variables: {
      data: expect.objectContaining({ teamId: 'team-1' }),
    },
  });
});

it('does not seed the default team before the team list resolves', async () => {
  mocks.validatedTeamPreference = { teamId: 'team-1', isResolved: false };

  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  const data = mocks.createNote.mock.calls[0]?.[0]?.variables?.data;

  expect(data.teamId).toBeUndefined();
});

it('seeds the default team when the team list resolves later', async () => {
  mocks.validatedTeamPreference = { teamId: null, isResolved: false };

  const view = await renderScreen();

  mocks.validatedTeamPreference = { teamId: 'team-1', isResolved: true };
  await view.rerender(screenElement());

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.createNote).toHaveBeenCalledWith({
    variables: {
      data: expect.objectContaining({ teamId: 'team-1' }),
    },
  });
});

it('does not send a team when the active organization has no validated default', async () => {
  mocks.validatedTeamPreference = { teamId: null, isResolved: true };

  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  const data = mocks.createNote.mock.calls[0]?.[0]?.variables?.data;

  expect(data.teamId).toBeUndefined();
});

it('clears team references when the active organization changes', async () => {
  mocks.validatedTeamPreference = { teamId: 'team-a', isResolved: true };

  const view = await renderScreen();

  await seedTasks([{ ...draftTask('Call the client'), teamId: 'team-a' }]);

  mocks.activeOrgId = 'org-2';
  mocks.validatedTeamPreference = { teamId: null, isResolved: true };
  await view.rerender(screenElement());

  await fireEvent.press(view.getByText('submit'));

  const data = mocks.createNote.mock.calls[0]?.[0]?.variables?.data;

  expect(data.organizationId).toBe('org-2');
  expect(data.teamId).toBeNull();
  expect(data.tasks[0].teamId).toBeNull();
});

it("seeds the new organization's default team after an organization change", async () => {
  mocks.validatedTeamPreference = { teamId: 'team-a', isResolved: true };

  const view = await renderScreen();

  mocks.activeOrgId = 'org-2';
  mocks.validatedTeamPreference = { teamId: 'team-b', isResolved: true };
  await view.rerender(screenElement());

  await fireEvent.press(view.getByText('submit'));

  const data = mocks.createNote.mock.calls[0]?.[0]?.variables?.data;

  expect(data.organizationId).toBe('org-2');
  expect(data.teamId).toBe('team-b');
});

it("re-seeds the new organization's default after a manual team selection", async () => {
  mocks.validatedTeamPreference = { teamId: 'team-a', isResolved: true };

  const view = await renderScreen();

  await act(async () => {
    mocks.formSetValue?.('teamId', 'team-manual', { shouldDirty: true });
  });

  mocks.activeOrgId = 'org-2';
  mocks.validatedTeamPreference = { teamId: 'team-b', isResolved: true };
  await view.rerender(screenElement());

  await fireEvent.press(view.getByText('submit'));

  const data = mocks.createNote.mock.calls[0]?.[0]?.variables?.data;

  expect(data.organizationId).toBe('org-2');
  expect(data.teamId).toBe('team-b');
});

it('does not clear the team when the active organization resolves for the first time', async () => {
  mocks.activeOrgId = null;
  mocks.validatedTeamPreference = { teamId: null, isResolved: true };

  const view = await renderScreen();

  await act(async () => {
    mocks.formSetValue?.('teamId', 'team-1', { shouldDirty: true });
  });

  mocks.activeOrgId = 'org-1';
  await view.rerender(screenElement());

  await fireEvent.press(view.getByText('submit'));

  const data = mocks.createNote.mock.calls[0]?.[0]?.variables?.data;

  expect(data.teamId).toBe('team-1');
});

it('handles an organization change when tasks are not populated', async () => {
  mocks.validatedTeamPreference = { teamId: 'team-a', isResolved: true };

  const view = await renderScreen();

  await act(async () => {
    mocks.formSetValue?.('tasks', undefined, { shouldDirty: false });
  });

  mocks.activeOrgId = 'org-2';
  mocks.validatedTeamPreference = { teamId: null, isResolved: true };
  await view.rerender(screenElement());

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.createNote).toHaveBeenCalled();
});

it('shows the server reason when a create is refused', async () => {
  mocks.createNote.mockResolvedValue({
    data: {
      createNote: {
        __typename: 'OperationInfo',
        messages: [
          {
            __typename: 'OperationMessage',
            kind: 'VALIDATION',
            field: 'team',
            message: 'The selected team does not belong to this organization.',
          },
        ],
      },
    },
  });

  const view = await renderScreen();

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.showSnackbar).toHaveBeenCalledWith({
    message:
      'Failed to submit interaction: The selected team does not belong to this organization.',
    type: 'error',
  });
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

/**
 * The header's discard modal is built by `setOptions`, so the test renders the
 * `headerLeft` the screen handed the navigator and presses the discard control
 * the modal mock exposes.
 */
async function renderDiscard() {
  const options = mocks.setOptions.mock.calls.at(-1)?.[0] as
    | { headerLeft?: () => ReactElement }
    | undefined;
  const headerLeft = options?.headerLeft;

  expect(headerLeft).toBeDefined();

  return render(headerLeft!());
}

it('records an intentional discard of a creation journey', async () => {
  await renderScreen();
  const view = await renderDiscard();

  await fireEvent.press(view.getByText('discard'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormDiscarded,
    { mode: 'create', flow_id: FLOW_ID },
  );
});

it('records a discard with no journey id when the form was linked directly', async () => {
  await render(<NoteEditorScreen mode="create" clientProfileId="client-1" />);
  const view = await renderDiscard();

  await fireEvent.press(view.getByText('discard'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormDiscarded,
    { mode: 'create' },
  );
});

it('records a discarded edit', async () => {
  await render(<NoteEditorScreen mode="edit" noteId="note-1" />);
  const view = await renderDiscard();

  await fireEvent.press(view.getByText('discard'));

  // An edit has no journey to join; the mode is the only distinction.
  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormDiscarded,
    { mode: 'edit' },
  );
});

it("records a discard from the form's own cancel control", async () => {
  const view = await renderScreen();

  await fireEvent.press(view.getByText('cancel'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionFormDiscarded,
    { mode: 'create', flow_id: FLOW_ID },
  );
});

it('reports a submitted update of an existing interaction', async () => {
  mocks.noteData = { note: noteFixture };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { id: 'note-1' } },
  });

  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionUpdated,
    { submitted: true },
  );
});

it('reports an edit saved for later as not submitted', async () => {
  mocks.noteData = { note: noteFixture };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { id: 'note-1' } },
  });

  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await fireEvent.press(view.getByText('save draft'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.InteractionUpdated,
    { submitted: false },
  );
});

/** Lets a save's whole continuation run before the next assertion. */
async function flushSave() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

it('drops a second submit while the first save is running', async () => {
  await renderScreen();

  // Two taps in one tick. The handler is called directly because
  // `fireEvent.press` awaits the promise the handler returns, which would let
  // the first save finish before the second tap and hide the guard.
  await act(async () => {
    mocks.submit?.();
    mocks.submit?.();
  });

  // Two taps used to create two interactions under one flow id.
  expect(mocks.createNote).toHaveBeenCalledTimes(1);

  await flushSave();
});

it('can save again after a failed save', async () => {
  mocks.createNote
    .mockResolvedValueOnce({
      data: { createNote: { __typename: 'OperationInfo', messages: [] } },
    })
    .mockResolvedValueOnce(created);

  const view = await renderScreen();

  // The first save is awaited, so it has returned and released the guard.
  await fireEvent.press(view.getByText('submit'));
  await fireEvent.press(view.getByText('submit'));

  // The guard must be released on failure, or the form is unsaveable.
  expect(mocks.createNote).toHaveBeenCalledTimes(2);
});

it('reports the tasks an edit persisted, and only the new ones', async () => {
  // The note already holds a task, and `editedTask()` is the form's untouched
  // copy of it — so "only the new ones" has a persisted task to exclude.
  mocks.noteData = { note: noteWithTask };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { id: 'note-1' } },
  });
  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await seedTasks([editedTask(), draftTask('Call the client', 'task-flow-1')]);

  await fireEvent.press(view.getByText('submit'));

  // The edit also reports `interaction_updated`, so count only task reports.
  const taskCalls = mocks.captureAnalytics.mock.calls.filter(
    ([event]) => event === AnalyticsEvent.TaskCreated,
  );

  expect(taskCalls).toHaveLength(1);
  expect(taskCalls[0]).toEqual([
    AnalyticsEvent.TaskCreated,
    {
      source: TaskCreationSource.InteractionForm,
      flow_id: 'task-flow-1',
    },
  ]);

  // The persisted task was left alone, so it is not an edit either.
  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskUpdated,
    expect.anything(),
  );
});

it('reports a task added while creating the interaction', async () => {
  const view = await renderScreen();

  await seedTasks([draftTask('Call the client', 'task-flow-1')]);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskCreated,
    {
      source: TaskCreationSource.InteractionForm,
      flow_id: 'task-flow-1',
    },
  );
});

it('reports nothing when the edit is refused', async () => {
  mocks.noteData = { note: noteFixture };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { __typename: 'OperationInfo', messages: [] } },
  });
  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await seedTasks([draftTask('Call the client', 'task-flow-1')]);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
  expect(mocks.showSnackbar).toHaveBeenCalled();
});

it('reports no task when the create is refused', async () => {
  // A refused create persists neither the interaction nor the draft task the
  // form was holding, so the task's journey must not be completed either.
  mocks.createNote.mockResolvedValue({
    data: { createNote: { __typename: 'OperationInfo', messages: [] } },
  });
  const view = await renderScreen();

  await seedTasks([draftTask('Call the client', 'task-flow-1')]);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskCreated,
    expect.anything(),
  );
  expect(mocks.showSnackbar).toHaveBeenCalled();
});

it('reports a task the interaction edit changed', async () => {
  mocks.noteData = { note: noteWithTask };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { id: 'note-1' } },
  });
  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await seedTasks([editedTask({ description: 'Left a voicemail' })]);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskUpdated,
    { source: TaskUpdateSource.InteractionForm },
  );
});

it('reports a task status the interaction edit changed', async () => {
  mocks.noteData = { note: noteWithTask };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { id: 'note-1' } },
  });
  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await seedTasks([editedTask({ status: TaskStatusEnum.Completed })]);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskStatusUpdated,
    {
      from: 'to_do',
      to: 'completed',
      source: TaskStatusUpdateSource.InteractionForm,
    },
  );
  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskUpdated,
    expect.anything(),
  );
});

it('reports no task change when the interaction edit left the tasks alone', async () => {
  mocks.noteData = { note: noteWithTask };
  mocks.createNote.mockResolvedValue({
    data: { updateNote: { id: 'note-1' } },
  });
  const view = await render(<NoteEditorScreen mode="edit" noteId="note-1" />);

  await fireEvent.press(view.getByText('submit'));

  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskUpdated,
    expect.anything(),
  );
  expect(mocks.captureAnalytics).not.toHaveBeenCalledWith(
    AnalyticsEvent.TaskStatusUpdated,
    expect.anything(),
  );
});
