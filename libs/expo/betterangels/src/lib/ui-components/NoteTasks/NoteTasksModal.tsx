import { TaskStatusEnum, UpdateTaskInput } from '../../apollo';
import { TaskForm } from '../TaskForm';
import { TaskFormData } from '../TaskForm/TaskForm';

interface INoteTasksModalProps {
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
  const { teamId, task, onSubmit, onDelete, closeModal } = props;

  /**
   * A draft edit only changes the interaction form's copy; the interaction save
   * writes it. There is no live task write from this sheet.
   */
  const handleSave = (formData: TaskFormData) => {
    onSubmit?.(formData, task?.id);
    closeModal();
  };

  const handleDelete = () => {
    if (!task?.id || !onDelete) {
      closeModal();

      return;
    }

    return onDelete(task.id);
  };

  const initialValues: Partial<TaskFormData> = {
    summary: task?.summary || '',
    description: task?.description || '',
    status: task?.status || TaskStatusEnum.ToDo,
    teamId: task?.teamId ?? teamId ?? '',
    assigneeId: task?.assigneeId ?? '',
  };

  return (
    <TaskForm
      initialValues={initialValues}
      onSubmit={handleSave}
      onCancel={closeModal}
      onDelete={onDelete ? handleDelete : undefined}
    />
  );
}
