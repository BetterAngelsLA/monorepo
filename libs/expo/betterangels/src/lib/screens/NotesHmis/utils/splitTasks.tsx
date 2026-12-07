import { DraftTask } from '../NoteFormHmis';
import { isTemporaryIdHmis } from './isTemporaryIdHmis';

export default function splitTasks(tasks?: DraftTask[]) {
  const draftTasks = tasks ?? [];

  // CREATE tasks: (no id), not marked for deletion
  const toCreateTask = draftTasks.filter(
    (s) => isTemporaryIdHmis(s.id) && !s.markedForDeletion,
  );

  // UPDATE tasks: persisted (has id), not marked for deletion
  const toUpdateTask = draftTasks.filter(
    (s) => !!s.id && !isTemporaryIdHmis(s.id) && !s.markedForDeletion,
  );

  // DELETE tasks: persisted rows (has id) explicitly marked for deletion
  const toDeleteTask = draftTasks.filter(
    (s) => !!s.id && !isTemporaryIdHmis(s.id) && !!s.markedForDeletion,
  );

  return { toCreateTask, toUpdateTask, toDeleteTask };
}
