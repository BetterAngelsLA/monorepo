import { z } from 'zod';
import { CreateNoteServiceInput, LocationInput } from '../../apollo';
import { TaskFormSchema } from '../../ui-components/TaskForm';

/** Form-local extension of the GraphQL input – carries a display label. */
export type NoteFormServiceItem = CreateNoteServiceInput & { label?: string };

const ServiceInputSchema = z.custom<NoteFormServiceItem>();

const LocationSchema = z.custom<LocationInput>().nullable();

/**
 * A follow-up task held in the interaction form.
 *
 * `taskFlowId` is minted when the worker opens the task modal for a task
 * that does not exist yet, and it is what pairs that start with the
 * `task_created` reported once an interaction save persists the task. It is part
 * of the form schema — rather than a widened cast at each place that reads it —
 * so a draft task cannot lose it between the form and the save that reports it.
 * A task loaded from the server carries none, which is what keeps it from being
 * counted as newly created.
 */
const NoteTaskSchema = TaskFormSchema.extend({
  taskFlowId: z.string().optional(),
});

export const NoteFormSchema = z.object({
  purpose: z.string().nullable().optional(),
  interactedAt: z.string().nullable().optional(),
  teamId: z.string().nullable().optional(),
  location: LocationSchema,
  providedServices: z.array(ServiceInputSchema),
  requestedServices: z.array(ServiceInputSchema),
  tasks: z.array(NoteTaskSchema),
  publicNote: z.string(),
});

/**
 * A task held in the interaction form before that interaction is saved.
 *
 * The form's own task type, so it carries `taskFlowId` (see `NoteTaskSchema`).
 * `NoteTasks` is typed with it too, which is what keeps the correlation id on
 * the task between the modal that mints it and the save that reports it.
 */
export type DraftTask = z.infer<typeof NoteTaskSchema>;

export type TNoteFormInputs = z.input<typeof NoteFormSchema>;

export const NOTE_FORM_EMPTY_STATE: TNoteFormInputs = {
  purpose: undefined,
  interactedAt: undefined,
  teamId: undefined,
  location: null,
  providedServices: [],
  requestedServices: [],
  tasks: [],
  publicNote: '',
};

type NoteFormFieldName = keyof typeof NoteFormSchema.shape;

export const NoteFormFieldNames = Object.keys(
  NoteFormSchema.shape,
) as NoteFormFieldName[];
