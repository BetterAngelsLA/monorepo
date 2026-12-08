import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  CTAButton,
  FieldCard,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { RefObject } from 'react';
import { ScrollView, View } from 'react-native';
import { TaskStatusEnum, UpdateTaskInput } from '../../apollo';
import {
  AnalyticsEvent,
  FormMode,
  TaskCreationSource,
  TaskUpdateSource,
  captureAnalytics,
  createFlowId,
} from '../../analytics';
import { useModalScreen } from '../../providers';
import type { DraftTask as LocalDraftTask } from '../../screens/NoteForm/schema';
import NoteTasksModal from './NoteTasksModal';

// Define the Form Data Interface Locally if not exported elsewhere
export interface TaskFormData {
  id?: string;
  summary: string | null;
  description?: string | null;
  status?: TaskStatusEnum | null;
  teamId?: string | null;
  assigneeId?: string | null;
}

interface INoteTasksProps {
  scrollRef: RefObject<ScrollView | null>;

  /** The interaction form's tasks; edits here stay in the form until it saves. */
  tasks?: (UpdateTaskInput | LocalDraftTask)[];
  onDraftTasksChange?: (tasks: LocalDraftTask[]) => void;

  /** The interaction's team, inherited by a task that has none. */
  teamId?: string | null;

  hideIfEmpty?: boolean;
}

export default function NoteTasks(props: INoteTasksProps) {
  const {
    tasks = [],
    scrollRef,
    teamId,
    onDraftTasksChange,
    hideIfEmpty = false,
  } = props;

  const { showModalScreen } = useModalScreen();

  // --- DRAFT HANDLERS ---
  const handleDraftSave = (
    data: TaskFormData,
    existingId?: string,
    flowId?: string,
  ) => {
    if (!onDraftTasksChange) return;

    const newTask: LocalDraftTask = {
      // eslint-disable-next-line react-hooks/purity -- Date.now() is called in event handler, not render
      id: existingId || `temp-${Date.now()}`,
      summary: data.summary,
      description: data.description || '',
      status: (data.status as TaskStatusEnum) || TaskStatusEnum.ToDo,
      // `||`, not `??`: a cleared select reports '' and must land as null.
      teamId: data.teamId || teamId || null,
      assigneeId: data.assigneeId || null,
      // Carried until the interaction submit succeeds; the task is not durable
      // before that, so completion waits for `NoteEditorScreen`.
      taskFlowId: flowId,
    };

    if (existingId) {
      const updatedList = (tasks as LocalDraftTask[]).map((t) =>
        t.id === existingId ? newTask : t,
      );
      onDraftTasksChange(updatedList);
    } else {
      onDraftTasksChange([...(tasks as LocalDraftTask[]), newTask]);
    }
  };

  const handleDraftDelete = (id: string) => {
    if (!onDraftTasksChange) return;
    const updatedList = (tasks as LocalDraftTask[]).filter((t) => t.id !== id);
    onDraftTasksChange(updatedList);
  };

  const openModal = (taskToEdit?: UpdateTaskInput | LocalDraftTask) => {
    // A draft being edited already carries the id its creation minted; a task
    // loaded from the server carries none, so its edit is a start of its own
    // (below) rather than a second creation.
    const existingFlowId =
      taskToEdit && 'taskFlowId' in taskToEdit
        ? taskToEdit.taskFlowId
        : undefined;

    let flowId = existingFlowId;

    if (!taskToEdit) {
      // Adding a task starts a journey, which `task_created` completes.
      flowId = createFlowId();

      captureAnalytics(AnalyticsEvent.TaskFormOpened, {
        source: TaskCreationSource.InteractionForm,
        mode: FormMode.Create,
        flow_id: flowId,
      });
    } else if (!existingFlowId && taskToEdit.id) {
      /**
       * Editing a task that already exists is a start of its own — the detail's
       * edit form reports the same thing — and the interaction save completes
       * it with `task_updated`. A draft still inside its creation journey does
       * not start another.
       */
      captureAnalytics(AnalyticsEvent.TaskFormOpened, {
        mode: FormMode.Edit,
        source: TaskUpdateSource.InteractionForm,
      });
    }

    const taskId = taskToEdit?.id;

    const taskProp = taskToEdit
      ? ({
          id: taskToEdit.id,
          summary: taskToEdit.summary,
          description: taskToEdit.description || undefined,
          status: taskToEdit.status,
          teamId: taskToEdit.teamId,
          // Without this the modal opens with no assignee, and saving writes
          // that blank back — silently clearing a task's assignee.
          assigneeId: taskToEdit.assigneeId,
        } as UpdateTaskInput)
      : undefined;

    showModalScreen({
      presentation: 'fullScreenModal',
      title: 'Follow-Up Task',
      renderContent: ({ close }) => (
        <NoteTasksModal
          task={taskProp}
          teamId={teamId}
          closeModal={close}
          onSubmit={(data) => handleDraftSave(data, taskId, flowId)}
          onDelete={
            taskId
              ? () => {
                  handleDraftDelete(taskId);
                  close();
                }
              : undefined
          }
        />
      ),
    });
  };

  // 1. View Mode Logic: If hideIfEmpty is true AND no tasks, render nothing.
  if (hideIfEmpty && tasks.length === 0) {
    return null;
  }

  // 2. Logic: If no tasks, show the card (in Edit/Create modes), but NO header action.
  return (
    <FieldCard
      scrollRef={scrollRef}
      mb="xs"
      actionName={null}
      title="Follow-Up Tasks"
      setExpanded={() => {
        // If the list is empty, clicking the header/card opens the Add Modal
        if (!tasks.length) openModal();
      }}
    >
      <View style={{ gap: Spacings.xs }}>
        {tasks.map((item, index) => (
          <CTAButton
            key={item.id || index}
            onPress={() => openModal(item)}
            label={item.summary || 'Untitled Task'}
          />
        ))}
      </View>

      {/* 3. Bottom Button: ONLY show if we have at least 1 task */}
      {tasks.length > 0 && (
        <View style={{ paddingVertical: Spacings.md }}>
          <TextButton
            title="Add Another Task"
            onPress={() => openModal()}
            color={Colors.PRIMARY}
            accessibilityHint="Adds a new task"
          />
        </View>
      )}
    </FieldCard>
  );
}
