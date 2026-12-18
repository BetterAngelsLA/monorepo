import { useMutation } from '@apollo/client/react';
import { getOperationInfoAsString } from '@monorepo/ba-platform';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  CTAButton,
  FieldCard,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { RefObject } from 'react';
import { ScrollViewInstance, View } from 'react-native';
import { TaskStatusEnum, UpdateTaskInput } from '../../apollo';
import {
  AnalyticsEvent,
  FormMode,
  TaskCreationSource,
  TaskUpdateSource,
  captureAnalytics,
  createFlowId,
} from '../../analytics';
import { useActiveOrgId, useSnackbar } from '../../hooks';
import { useModalScreen } from '../../providers';
import type { DraftTask as LocalDraftTask } from '../../screens/NoteForm/schema';
import { CreateTaskDocument } from '../TaskForm/__generated__/createTask.generated';
import { DeleteTaskDocument } from '../TaskForm/__generated__/deleteTask.generated';
import { deleteTaskMeta } from '../TaskForm/__generated__/deleteTask_meta.generated';
import { UpdateTaskDocument } from '../TaskForm/__generated__/updateTask.generated';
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
  clientProfileId?: string;
  /** The Clarity client id, for a task about an HMIS client. */
  clientHmisId?: string;
  noteId?: string;
  hmisNoteId?: string;
  scrollRef: RefObject<ScrollViewInstance | null>;

  // Mode Props
  isDraftMode?: boolean;
  tasks?: (UpdateTaskInput | LocalDraftTask)[];
  onDraftTasksChange?: (tasks: LocalDraftTask[]) => void;

  // Live Handlers
  refetch?: () => void;
  teamId?: string | null;

  // Visibility
  hideIfEmpty?: boolean;
}

export default function NoteTasks(props: INoteTasksProps) {
  const {
    clientProfileId,
    clientHmisId,
    noteId,
    hmisNoteId,
    tasks = [],
    scrollRef,
    refetch,
    teamId,
    isDraftMode = false,
    onDraftTasksChange,
    hideIfEmpty = false,
  } = props;

  const { showModalScreen } = useModalScreen();
  const { showSnackbar } = useSnackbar();
  const activeOrgId = useActiveOrgId();

  // --- MUTATIONS ---
  const [createTask] = useMutation(CreateTaskDocument);
  const [updateTask] = useMutation(UpdateTaskDocument);
  const [deleteTask] = useMutation(DeleteTaskDocument, {
    update(cache, { data }) {
      if (data?.deleteTask?.__typename !== 'DeletedObjectType') {
        console.error(
          `[DeleteTask] failed to delete Task __typename DeletedObjectType missing from response.`,
        );

        return;
      }

      // Cache store ID is a string, so must convert
      const deletedId = String(data.deleteTask.id);

      cache.evict({
        // Note `__typename: 'TaskType'` is not in the response payload. It uses a generic `DeletedObjectType`.
        id: cache.identify({ __typename: 'TaskType', id: deletedId }),
      });

      // clean up
      cache.gc();
    },
  });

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

  // --- LIVE HANDLERS ---
  const handleLiveSave = async (data: TaskFormData, existingId?: string) => {
    try {
      const cleanStatus = data.status || undefined;
      const cleanTeamId = !data.teamId ? null : data.teamId;

      if (existingId) {
        await updateTask({
          variables: {
            data: {
              ...data,
              status: cleanStatus,
              teamId: cleanTeamId,
              id: existingId,
            },
          },
        });
      } else {
        if (!activeOrgId) return;

        delete data.id;
        await createTask({
          variables: {
            data: {
              ...data,
              summary: data.summary || '',
              status: cleanStatus,
              clientProfile: clientProfileId,
              clientHmisId,
              teamId: cleanTeamId ?? teamId ?? undefined,
              // Handle linking to either Note type
              note: noteId ?? undefined,
              hmisNoteHmisId: hmisNoteId,
              organizationId: activeOrgId,
            },
          },
        });
      }
      refetch?.();
    } catch (err) {
      console.error(err);
      showSnackbar({ message: 'Failed to save task', type: 'error' });
    }
  };

  const handleLiveDelete = async (id: string, onDeleted: () => void) => {
    try {
      const response = await deleteTask({
        variables: { id },
      });

      const result = response.data?.deleteTask;

      // A refusal is returned as `OperationInfo` in `data`, not thrown, so
      // without this the modal closed as if the delete had worked.
      if (result?.__typename !== deleteTaskMeta.successTypename) {
        const opInfo = getOperationInfoAsString(
          response,
          deleteTaskMeta.operationKey,
        );

        throw new Error(opInfo ?? 'Unexpected response from the server.');
      }

      refetch?.();
      showSnackbar({ message: 'Task deleted', type: 'success' });
      onDeleted();
    } catch (err) {
      console.error('Error deleting task:', err);
      showSnackbar({ message: 'Failed to delete task', type: 'error' });
    }
  };

  const onSave = (data: TaskFormData, existingId?: string, flowId?: string) => {
    if (isDraftMode) {
      return handleDraftSave(data, existingId, flowId);
    }

    return handleLiveSave(data, existingId);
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
          clientProfileId={clientProfileId}
          clientHmisId={clientHmisId}
          noteId={noteId}
          hmisNoteId={hmisNoteId}
          task={taskProp}
          teamId={teamId}
          // ESLint Fix: async fallback
          refetch={refetch || (async () => undefined)}
          closeModal={close}
          // Unified Submit Handler
          onSubmit={(data) => onSave(data, taskToEdit?.id, flowId)}
          // Unified Delete Handler (Show button if ID exists, regardless of mode)
          onDelete={
            taskToEdit?.id
              ? () => {
                  if (isDraftMode) {
                    handleDraftDelete(taskToEdit.id as string);
                    close();

                    return;
                  }

                  return handleLiveDelete(taskToEdit.id as string, close);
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
      // With no tasks the header opens the Add modal; the list itself is
      // interactive content, so it is not a card trigger.
      onToggle={tasks.length === 0 ? openModal : undefined}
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
