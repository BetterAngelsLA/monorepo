import { TaskStatusEnum } from '../apollo';

/**
 * A task's fields reduced to what a save can change and a worker can see.
 *
 * Two surfaces diff "what the form holds" against "what was persisted" — the
 * task detail's edit form and the interaction form's task modal — so the
 * normalisation lives in one place. The pickers report `''` for "nothing
 * selected", which must read the same as the API's `null`; and a task with no
 * status reads as "to do", which is what every control displays for one.
 */
export type TaskFields = {
  summary: string;
  description: string;
  status: TaskStatusEnum;
  teamId: string | null;
  assigneeId: string | null;
};

type TaskFormValue = {
  summary?: string | null;
  description?: string | null;
  status?: TaskStatusEnum | null;
  teamId?: string | null;
  assigneeId?: string | null;
};

type TaskQueryValue = {
  summary?: string | null;
  description?: string | null;
  status?: TaskStatusEnum | null;
  team?: { id: string } | null;
  assignee?: { id: string } | null;
};

/** The fields of a task held in a form. */
export function formTaskFields(task: TaskFormValue): TaskFields {
  return {
    summary: task.summary ?? '',
    description: task.description ?? '',
    status: task.status ?? TaskStatusEnum.ToDo,
    // `||`, not `??`: a cleared picker reports `''` and must land as null.
    teamId: task.teamId || null,
    assigneeId: task.assigneeId || null,
  };
}

/** The fields of a persisted task, as a query returns it. */
export function queryTaskFields(task: TaskQueryValue): TaskFields {
  return {
    summary: task.summary ?? '',
    description: task.description ?? '',
    status: task.status ?? TaskStatusEnum.ToDo,
    teamId: task.team?.id ?? null,
    assigneeId: task.assignee?.id ?? null,
  };
}

/**
 * Whether a save changed anything the status does not cover.
 *
 * `task_updated` measures these fields only: a save that moves nothing but the
 * status is a transition, reported as `task_status_updated`, so the two events
 * stay disjoint and can be read side by side.
 */
export function hasContentChanges(
  next: TaskFields,
  previous: TaskFields,
): boolean {
  return (
    next.summary !== previous.summary ||
    next.description !== previous.description ||
    next.teamId !== previous.teamId ||
    next.assigneeId !== previous.assigneeId
  );
}

export function hasStatusChange(
  next: TaskFields,
  previous: TaskFields,
): boolean {
  return next.status !== previous.status;
}
