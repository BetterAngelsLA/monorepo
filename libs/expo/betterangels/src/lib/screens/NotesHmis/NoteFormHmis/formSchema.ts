import { format } from 'date-fns';
import { z } from 'zod';
import { ServiceRequestTypeEnum, TaskStatusEnum } from '../../../apollo';

// ----------------------------------------------------------------------
// 1. Local Draft Task Type
// ----------------------------------------------------------------------
/**
 * A task held in the form before the interaction that owns it is saved.
 *
 * `analyticsFlowId` links the creation the worker started to the `task_created`
 * reported once an interaction save persists it: a task added here is not
 * durable until then, so its completion is reported from the save, not from the
 * modal. A task the form loaded from the server carries none — it became
 * durable at an earlier save and must not be counted again.
 */
export type DraftTask = z.infer<typeof TaskFormSchema> & {
  analyticsFlowId?: string;
};

const TaskFormSchema = z.object({
  id: z.string().optional(),
  summary: z.string().min(1, 'Title is required.').nullable(),
  teamId: z.string().nullable(),
  assigneeId: z.string().nullable(),
  description: z.string().nullable(),
  status: z
    .enum(TaskStatusEnum, {
      error: () => 'Status is required',
    })
    .nullable(),
  markedForDeletion: z.boolean().optional(),
});

// ----------------------------------------------------------------------
// 2. Validation Schema
// ----------------------------------------------------------------------

export type LocationDraft =
  | Partial<{
      latitude: number;
      longitude: number;
      formattedAddress: string;
      shortAddressName: string;
      components?: unknown;
    }>
  | undefined;

export const LocationSchema = z
  .object({
    latitude: z.number().gte(-90).lte(90),
    longitude: z.number().gte(-180).lte(180),
    formattedAddress: z.string().min(1, 'Required'),
    shortAddressName: z.string().optional(),
    components: z.any().optional(), // accept array/object from Google
  })
  .strict();

export type ServicesDraft = Partial<
  Record<
    ServiceRequestTypeEnum,
    {
      serviceRequests: {
        id: string;
        service?: { id: string; label: string } | null;
        markedForDeletion?: boolean;
        serviceOther?: string | null;
      }[];
    }
  >
>;

export const NoteFormSchemaHmis = z.object({
  title: z.string().min(1, 'Purpose is required.'),
  date: z
    .date()
    .optional()
    .refine(
      (val) => val instanceof Date && !Number.isNaN(val.getTime()),
      'Date is required.',
    ),
  refClientProgram: z.string(),
  note: z.string().min(1, 'Note is required.'),
  location: LocationSchema.optional(),

  // FIX 1: Remove .default([]). This makes the field REQUIRED in the type definition,
  // preventing the "undefined is not assignable to LocalDraftTask[]" error.
  tasks: z.array(TaskFormSchema).optional(),
  services: z.custom<ServicesDraft>().optional(),
});

// ----------------------------------------------------------------------
// 3. Types
// ----------------------------------------------------------------------

// We explicitly intersect to ensure the TypeScript type for draftTasks is robust
export type TNoteFormInputsHmis = z.input<typeof NoteFormSchemaHmis>;

// ----------------------------------------------------------------------
// 4. Output Schema (API Payload)
// ----------------------------------------------------------------------

export const NoteFormSchemaOutputHmis = NoteFormSchemaHmis.extend({
  date: z.date(), // required
}).transform(({ date, ...rest }) => ({
  ...rest,
  date: format(date, 'yyyy-MM-dd'),
}));

export type TNoteFormOutputsHmis = z.output<typeof NoteFormSchemaOutputHmis>;

// ----------------------------------------------------------------------
// 5. Empty States
// ----------------------------------------------------------------------

export const noteFormEmptyStateHmis: TNoteFormInputsHmis = {
  title: '',
  date: undefined,
  refClientProgram: '',
  note: '',
  location: undefined,
  tasks: [],
  services: {},
};

export const getNoteFormEmptyStateHmis = (): TNoteFormInputsHmis => ({
  ...noteFormEmptyStateHmis,
  date: new Date(),
});

// ----------------------------------------------------------------------
// 6. Field Names
// ----------------------------------------------------------------------

type NoteFormFieldNameHmis = keyof typeof NoteFormSchemaHmis.shape;

export const NoteFormFieldNamesHmis = Object.keys(
  NoteFormSchemaHmis.shape,
) as NoteFormFieldNameHmis[];
