import { useMutation } from '@apollo/client/react';
import { useCallback } from 'react';
import { useActiveOrgId } from '../../../hooks';
import { CreateTaskDocument } from '../../../ui-components/TaskForm/__generated__/createTask.generated';
import { DeleteTaskDocument } from '../../../ui-components/TaskForm/__generated__/deleteTask.generated';
import { UpdateTaskDocument } from '../../../ui-components/TaskForm/__generated__/updateTask.generated';
import type { DraftTask } from '../NoteFormHmis';
import splitTasks from './splitTasks';
import { toClearableId } from './toClearableId';

export function useApplyTasks() {
  const [createTask] = useMutation(CreateTaskDocument);
  const [updateTask] = useMutation(UpdateTaskDocument);
  const [deleteTask] = useMutation(DeleteTaskDocument);
  const activeOrgId = useActiveOrgId();

  const applyTasks = useCallback(
    async (
      tasks: DraftTask[] | undefined,
      hmisNoteId: string,
      clientHmisId: string,
    ) => {
      const { toCreateTask, toUpdateTask, toDeleteTask } = splitTasks(tasks);

      // Creates need an org to anchor to (none remembered / none to join).
      // Reject rather than skip: the caller runs this inside the note save's
      // try/catch, so throwing surfaces a failure, while resolving discards the
      // drafts with no signal.  Updates and deletes name their row and still run.
      if (!activeOrgId && toCreateTask.length > 0) {
        throw new Error('Cannot create tasks without an active organization.');
      }

      if (activeOrgId) {
        for (const s of toCreateTask) {
          const result = await createTask({
            variables: {
              data: {
                summary: s.summary || '',
                teamId: s.teamId || undefined,
                assigneeId: s.assigneeId || undefined,
                description: s.description,
                status: s.status,
                clientHmisId,
                hmisNoteHmisId: hmisNoteId,
                organizationId: activeOrgId,
              },
            },
          });

          if (result.data?.createTask?.__typename === 'OperationInfo') {
            throw new Error(
              result.data.createTask.messages?.[0]?.message ||
                'A task could not be created.',
            );
          }
        }
      }

      for (const s of toDeleteTask) {
        const result = await deleteTask({
          variables: { id: String(s.id) },
        });

        if (result.data?.deleteTask?.__typename === 'OperationInfo') {
          throw new Error(
            result.data.deleteTask.messages?.[0]?.message ||
              'A task could not be deleted.',
          );
        }
      }

      for (const s of toUpdateTask) {
        const result = await updateTask({
          variables: {
            data: {
              // safe: splitTasks guarantees id for update tasks
              // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
              id: s.id!,
              summary: s.summary,
              teamId: toClearableId(s.teamId),
              assigneeId: toClearableId(s.assigneeId),
              description: s.description,
              status: s.status,
            },
          },
        });

        if (result.data?.updateTask?.__typename === 'OperationInfo') {
          throw new Error(
            result.data.updateTask.messages?.[0]?.message ||
              'A task could not be saved.',
          );
        }
      }
    },
    [activeOrgId, createTask, deleteTask, updateTask],
  );

  return { applyTasks };
}
