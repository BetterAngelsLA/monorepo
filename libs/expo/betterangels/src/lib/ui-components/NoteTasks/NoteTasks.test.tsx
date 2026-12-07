import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import {
  AnalyticsEvent,
  TaskCreationSource,
  TaskUpdateSource,
} from '../../analytics';
import { TaskStatusEnum } from '../../apollo';
import NoteTasks from './index';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  showModalScreen: vi.fn(),
}));

const FLOW_ID = '018f4c0e-0000-7000-8000-000000000001';

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [vi.fn()],
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  CTAButton: ({ label, onPress }: { label?: string; onPress?: () => void }) => (
    <Text onPress={onPress}>{label}</Text>
  ),
  FieldCard: ({ children }: { children?: unknown }) => <>{children}</>,
  TextButton: ({
    title,
    onPress,
  }: {
    title?: string;
    onPress?: () => void;
  }) => <Text onPress={onPress}>{title}</Text>,
}));

vi.mock('../../analytics', async () => {
  const actual =
    await vi.importActual<typeof import('../../analytics')>('../../analytics');

  return {
    ...actual,
    captureAnalytics: mocks.captureAnalytics,
    createFlowId: () => FLOW_ID,
  };
});

vi.mock('../../hooks', () => ({
  useActiveOrgId: () => 'org-1',
  useSnackbar: () => ({ showSnackbar: vi.fn() }),
}));

vi.mock('../../providers', () => ({
  useModalScreen: () => ({ showModalScreen: mocks.showModalScreen }),
}));

vi.mock('./NoteTasksModal', () => ({
  default: ({ onSubmit }: { onSubmit?: (data: unknown) => void }) => (
    <Text
      onPress={() =>
        onSubmit?.({
          summary: 'Call the client',
          description: '',
          status: 'TO_DO',
          teamId: null,
          assigneeId: null,
        })
      }
    >
      submit task
    </Text>
  ),
}));

const scrollRef = { current: null };

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  mocks.showModalScreen.mockReset();
});

it('reports starting a task from the interaction form', async () => {
  const view = await render(
    <NoteTasks
      clientProfileId="client-1"
      isDraftMode
      tasks={[{ id: 'task-1', summary: 'Existing' }]}
      onDraftTasksChange={vi.fn()}
      scrollRef={scrollRef}
    />,
  );

  await fireEvent.press(view.getByText('Add Another Task'));

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskFormOpened,
    {
      source: TaskCreationSource.InteractionForm,
      mode: 'create',
      flow_id: FLOW_ID,
    },
  );
  expect(mocks.showModalScreen).toHaveBeenCalled();
});

it('reports opening a persisted task as an edit, not a journey', async () => {
  const view = await render(
    <NoteTasks
      clientProfileId="client-1"
      isDraftMode
      tasks={[{ id: 'task-1', summary: 'Existing' }]}
      onDraftTasksChange={vi.fn()}
      scrollRef={scrollRef}
    />,
  );

  await fireEvent.press(view.getByText('Existing'));

  // A persisted task is edited, so it starts an edit — never a creation.
  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.TaskFormOpened,
    { mode: 'edit', source: TaskUpdateSource.InteractionForm },
  );
  expect(
    mocks.captureAnalytics.mock.calls.some(
      ([event, properties]) =>
        event === AnalyticsEvent.TaskFormOpened &&
        'flow_id' in (properties ?? {}),
    ),
  ).toBe(false);
});

it('does not start an edit for a draft still in its creation journey', async () => {
  const view = await render(
    <NoteTasks
      clientProfileId="client-1"
      isDraftMode
      tasks={[
        {
          id: 'temp-1',
          summary: 'New task',
          description: '',
          status: TaskStatusEnum.ToDo,
          teamId: null,
          assigneeId: null,
          taskFlowId: 'flow-1',
        },
      ]}
      onDraftTasksChange={vi.fn()}
      scrollRef={scrollRef}
    />,
  );

  await fireEvent.press(view.getByText('New task'));

  // Opening a draft continues its creation journey: no start of its own.
  expect(mocks.captureAnalytics).not.toHaveBeenCalled();
});

it('puts the journey id on the draft task it saves', async () => {
  const onDraftTasksChange = vi.fn();

  const view = await render(
    <NoteTasks
      clientProfileId="client-1"
      isDraftMode
      tasks={[{ id: 'task-1', summary: 'Existing' }]}
      onDraftTasksChange={onDraftTasksChange}
      scrollRef={scrollRef}
    />,
  );

  await fireEvent.press(view.getByText('Add Another Task'));

  const content = await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close: vi.fn() }),
  );

  await fireEvent.press(content.getByText('submit task'));

  /**
   * This is what pairs `task_form_opened` with the `task_created` the
   * interaction save reports. If it stops being carried here, the funnel loses
   * every interaction-form task completion without any test noticing.
   */
  expect(onDraftTasksChange).toHaveBeenCalledWith([
    expect.objectContaining({ id: 'task-1' }),
    expect.objectContaining({
      summary: 'Call the client',
      taskFlowId: FLOW_ID,
    }),
  ]);
});

it('keeps a draft task journey id when the draft is edited', async () => {
  const onDraftTasksChange = vi.fn();

  const view = await render(
    <NoteTasks
      clientProfileId="client-1"
      isDraftMode
      tasks={[
        {
          id: 'temp-1',
          summary: 'Existing',
          description: '',
          status: TaskStatusEnum.ToDo,
          teamId: null,
          assigneeId: null,
          taskFlowId: 'flow-existing',
        },
      ]}
      onDraftTasksChange={onDraftTasksChange}
      scrollRef={scrollRef}
    />,
  );

  await fireEvent.press(view.getByText('Existing'));

  const content = await render(
    mocks.showModalScreen.mock.calls[0][0].renderContent({ close: vi.fn() }),
  );

  await fireEvent.press(content.getByText('submit task'));

  expect(onDraftTasksChange).toHaveBeenCalledWith([
    expect.objectContaining({ id: 'temp-1', taskFlowId: 'flow-existing' }),
  ]);
});
