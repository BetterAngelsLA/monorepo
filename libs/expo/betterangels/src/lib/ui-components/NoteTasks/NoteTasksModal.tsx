import { useMutation } from '@apollo/client/react';
import { getOperationInfoAsString } from '@monorepo/ba-platform';
import { TaskStatusEnum, UpdateTaskInput } from '../../apollo';
import { useActiveOrgId, useSnackbar } from '../../hooks';

// 1. Import Mutations
import { TaskForm } from '../TaskForm';
import { CreateTaskDocument } from '../TaskForm/__generated__/createTask.generated';
import { DeleteTaskDocument } from '../TaskForm/__generated__/deleteTask.generated';
import { deleteTaskMeta } from '../TaskForm/__generated__/deleteTask_meta.generated';
import { UpdateTaskDocument } from '../TaskForm/__generated__/updateTask.generated';
import { TaskFormData, TTaskFormSubmitResult } from '../TaskForm/TaskForm';

interface INoteTasksModalProps {
  clientProfileId?: string;
  hmisClientProfileId?: string;
  noteId?: string;
  hmisNoteId?: string;
  refetch: () => void;
  teamId?: string | null;
  task?: UpdateTaskInput;
  onSubmit?: (data: TaskFormData, existingId?: string) => void;
  /**
   * Deletes the task. Awaited so the form stays in its "deleting" state while
   * the request is in flight. The handler owns closing this screen and the
   * user-facing error message.
   */
  onDelete?: (id: string) => Promise<void> | void;
  closeModal: () => void;
}

export default function NoteTasksModal(props: INoteTasksModalProps) {
  const {
    clientProfileId,
    hmisClientProfileId,
    noteId,
    hmisNoteId,
    refetch,
    teamId,
    task,
    onSubmit,
    onDelete,
    closeModal,
  } = props;

  const { showSnackbar } = useSnackbar();
  const activeOrgId = useActiveOrgId();

  const [createTask] = useMutation(CreateTaskDocument);
  const [updateTask] = useMutation(UpdateTaskDocument);
  const [deleteTask] = useMutation(DeleteTaskDocument, {
    update(cache, { data }) {
      if (data?.deleteTask?.__typename !== 'DeletedObjectType') {
        console.error(
          `[DeleteTask] failed to delete Task  __typename DeletedObjectType missing from response.`,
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

  const handleSave = async (
    formData: TaskFormData,
  ): Promise<TTaskFormSubmitResult | void> => {
    // A. Draft Mode
    if (onSubmit) {
      onSubmit(formData, task?.id);
      closeModal();
      return undefined;
    }

    // B. Live Mode
    try {
      const cleanStatus = formData.status || undefined;
      const cleanTeamId = !formData.teamId ? null : formData.teamId;
      const cleanAssigneeId = !formData.assigneeId ? null : formData.assigneeId;

      let result;

      if (task?.id) {
        result = await updateTask({
          variables: {
            data: {
              id: task.id,
              summary: formData.summary,
              description: formData.description,
              status: cleanStatus,
              teamId: cleanTeamId,
              assigneeId: cleanAssigneeId,
            },
          },
        });
      } else {
        if (!activeOrgId) return;

        result = await createTask({
          variables: {
            data: {
              summary: formData.summary || '',
              description: formData.description,
              status: cleanStatus,
              teamId: cleanTeamId ?? teamId ?? undefined,
              assigneeId: cleanAssigneeId,

              // FIX: Map IDs correctly based on which props are present
              clientProfile: clientProfileId ?? undefined,
              hmisClientProfile: hmisClientProfileId ?? undefined,

              note: noteId ?? undefined,
              hmisNote: hmisNoteId ?? undefined,

              organizationId: activeOrgId,
            },
          },
        });
      }
      // A rejected value (e.g. an assignee who is not in the task's org)
      // comes back as OperationInfo rather than an exception; without this the
      // sheet closed as if the save had worked.
      const payload =
        result.data && 'updateTask' in result.data
          ? result.data.updateTask
          : result.data && 'createTask' in result.data
            ? result.data.createTask
            : undefined;

      if (payload?.__typename === 'OperationInfo') {
        showSnackbar({
          message: payload.messages[0]?.message ?? 'Failed to save task.',
          type: 'error',
        });

        const first = payload.messages[0];
        const apiField = first?.field ?? null;
        const field =
          apiField === 'assignee'
            ? 'assigneeId'
            : apiField === 'team'
              ? 'teamId'
              : (apiField as keyof TaskFormData | null);

        return { field: field ?? undefined, message: first?.message ?? '' };
      }

      refetch();
      closeModal();
    } catch (error) {
      console.error('Task mutation error:', error);
      showSnackbar({ message: 'Failed to save task.', type: 'error' });
    }
  };

  const handleDelete = async () => {
    if (!task?.id) {
      closeModal();

      return;
    }

    if (onDelete) {
      // The handler owns the delete, including closing this screen. Awaiting
      // keeps the form's "deleting" state until the request settles.
      await onDelete(task.id);

      return;
    }

    try {
      const response = await deleteTask({
        variables: {
          id: task.id,
        },
      });

      const result = response.data?.deleteTask;

      // A refusal is returned as `OperationInfo` in `data`, not thrown, so
      // without this the sheet closed as if the delete had succeeded.
      if (result?.__typename !== deleteTaskMeta.successTypename) {
        const opInfo = getOperationInfoAsString(
          response,
          deleteTaskMeta.operationKey,
        );

        throw new Error(opInfo ?? 'Unexpected response from the server.');
      }

      refetch();
      closeModal();
    } catch (error) {
      console.error('Task delete error:', error);
      showSnackbar({ message: 'Failed to delete task.', type: 'error' });
    }
  };

  const initialValues: Partial<TaskFormData> = {
    summary: task?.summary || '',
    description: task?.description || '',
    status: task?.status || TaskStatusEnum.ToDo,
    teamId: task?.teamId ?? teamId ?? '',
    assigneeId: task?.assigneeId ?? '',
  };

  const showDelete = !!onDelete || !!task?.id;

  return (
    <TaskForm
      initialValues={initialValues}
      onSubmit={handleSave}
      onCancel={closeModal}
      onDelete={showDelete ? handleDelete : undefined}
    />
  );
}
