import { isoToDateSafe } from '@monorepo/shared/scalars';
import { ServiceRequestTypeEnum, TaskStatusEnum } from '../../../apollo';
import type { HmisDirectClientNoteItem } from '../../../hmisDirect/api';
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';
import type { HmisNoteLinkagesQuery } from '../graphql/__generated__/noteLinkages.generated';
import type {
  ServicesDraft,
  TNoteFormInputsHmis,
} from '../NoteFormHmis/formSchema';

type TLinkages = HmisNoteLinkagesQuery['hmisNoteLinkages'];

/** A Clarity date (`yyyy-MM-dd`) as the local Date the form carries. */
function toFormDate(value?: string | null): Date | undefined {
  if (!value) return undefined;

  const calendarDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  if (calendarDate) {
    return new Date(
      Number(calendarDate[1]),
      Number(calendarDate[2]) - 1,
      Number(calendarDate[3]),
    );
  }

  return isoToDateSafe(value);
}

function toLocation(
  location: TLinkages['location'] | undefined,
): TNoteFormInputsHmis['location'] {
  if (!location) return undefined;

  const point = location.point;

  if (!Array.isArray(point) || point.length < 2) return undefined;

  const address =
    location.address?.formattedAddress ||
    [
      location.address?.street,
      location.address?.city,
      location.address?.state,
      location.address?.zipCode,
    ]
      .filter(Boolean)
      .join(', ');

  // LocationSchema requires a non-empty formatted address; a pin without one
  // is not a location the form can carry.
  if (!address) return undefined;

  return {
    longitude: Number(point[0]),
    latitude: Number(point[1]),
    formattedAddress: address,
    shortAddressName: location.address?.street ?? undefined,
  };
}

function toServices(
  provided: TLinkages['providedServices'] | undefined,
  requested: TLinkages['requestedServices'] | undefined,
): ServicesDraft {
  const toBucket = (services: TLinkages['providedServices'] | undefined) => ({
    serviceRequests: (services ?? []).map((service) => ({
      id: service.id,
      service: service.service,
    })),
  });

  return {
    [ServiceRequestTypeEnum.Provided]: toBucket(provided),
    [ServiceRequestTypeEnum.Requested]: toBucket(requested),
  };
}

function toTasks(tasks: TLinkages['tasks'] | undefined) {
  return (tasks ?? [])
    .filter((task) => (task.summary ?? '').trim().length > 0)
    .map((task) => ({
      id: task.id,
      summary: task.summary ?? '',
      teamId: task.team?.id ?? null,
      assigneeId: task.assignee?.id ?? null,
      description: task.description ?? null,
      status: (task.status as TaskStatusEnum | null) ?? null,
    }));
}

/**
 * The edit form's initial values: Clarity's note plus what BetterAngels holds
 * about it. The note itself is Clarity's; location, services and tasks come
 * from the linkage query so an edit can change them.
 */
export function noteToFormHmis(
  note: HmisDirectClientNoteItem,
  linkages?: TLinkages,
): TNoteFormInputsHmis {
  return {
    title: note.title ?? '',
    date: toFormDate(note.date),
    refClientProgram:
      note.ref_client_program === null || note.ref_client_program === undefined
        ? ''
        : String(note.ref_client_program),
    note: stripHtml(note.note ?? ''),
    location: toLocation(linkages?.location),
    services: toServices(
      linkages?.providedServices,
      linkages?.requestedServices,
    ),
    tasks: toTasks(linkages?.tasks),
  };
}

/** Whether a location is the same as the one the form was seeded from. */
export function sameLocationHmis(
  a: TNoteFormInputsHmis['location'],
  b: TNoteFormInputsHmis['location'],
): boolean {
  if (!a || !b) return !a && !b;

  return (
    a.latitude === b.latitude &&
    a.longitude === b.longitude &&
    (a.formattedAddress ?? '').trim().toLowerCase() ===
      (b.formattedAddress ?? '').trim().toLowerCase()
  );
}
