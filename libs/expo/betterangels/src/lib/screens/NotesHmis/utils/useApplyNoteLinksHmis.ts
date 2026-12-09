import { useMutation } from '@apollo/client/react';
import { ServiceRequestTypeEnum } from '../../../apollo';
import {
  CreateServiceRequestHmisDocument,
  RemoveServiceRequestHmisDocument,
} from '../NoteCreateHmis/__generated__/ServiceRequestHmis.generated';
import { UpsertHmisNoteLocationHmisDocument } from '../NoteCreateHmis/__generated__/upsertHmisNoteLocation.generated';
import type { LocationDraft } from '../NoteFormHmis';
import { throwOnOperationInfoHmis } from './operationInfoHmis';
import splitBucket, { TBucket } from './splitBucket';
import { useApplyTasks } from './useApplyTasks';

export const SERVICE_REQUEST_TYPES_HMIS = [
  ServiceRequestTypeEnum.Provided,
  ServiceRequestTypeEnum.Requested,
] as const;

/**
 * Writes the BetterAngels-owned parts of a note around its Clarity id.
 *
 * Shared by create and edit: both attach a location, services and tasks to a
 * note that Clarity owns, and neither can do it until Clarity has the note id.
 */
export function useApplyNoteLinksHmis(clientHmisId: string) {
  const [upsertHmisNoteLocation] = useMutation(
    UpsertHmisNoteLocationHmisDocument,
  );
  const [deleteService] = useMutation(RemoveServiceRequestHmisDocument);
  const [createServiceRequest] = useMutation(CreateServiceRequestHmisDocument);
  const { applyTasks } = useApplyTasks();

  async function applyLocation(
    noteHmisId: string,
    location: LocationDraft,
  ): Promise<void> {
    if (!location) return;

    const locationResponse = await upsertHmisNoteLocation({
      variables: {
        data: {
          clientHmisId,
          noteHmisId,
          location: {
            point: [location.longitude, location.latitude],
            address: {
              formattedAddress: location.formattedAddress,
              addressComponents: JSON.stringify(location.components ?? []),
            },
          },
        },
      },
      errorPolicy: 'all',
    });

    if (locationResponse.error) {
      throw new Error(locationResponse.error.message);
    }

    throwOnOperationInfoHmis(
      locationResponse.data?.upsertHmisNoteLocation,
      'The location could not be attached.',
    );
  }

  async function applyServices(
    noteHmisId: string,
    type: ServiceRequestTypeEnum,
    bucket: TBucket | undefined,
  ): Promise<void> {
    const { toCreateStandard, toDeleteStandard, toCreateOther, toDeleteOther } =
      splitBucket(bucket);

    for (const s of toCreateStandard) {
      const result = await createServiceRequest({
        variables: {
          data: {
            clientHmisId,
            noteHmisId,
            serviceRequestType: type,
            serviceId: s.serviceId,
          },
        },
      });

      throwOnOperationInfoHmis(
        result.data?.createHmisNoteServiceRequest,
        'A service could not be attached.',
      );
    }

    for (const s of toDeleteStandard) {
      const result = await deleteService({
        variables: {
          data: {
            clientHmisId,
            serviceRequestId: s.serviceRequestId,
            noteHmisId,
          },
        },
      });

      throwOnOperationInfoHmis(
        result.data?.removeHmisNoteServiceRequest,
        'A service could not be removed.',
      );
    }

    for (const o of toCreateOther) {
      const result = await createServiceRequest({
        variables: {
          data: {
            clientHmisId,
            noteHmisId,
            serviceRequestType: type,
            serviceOther: o.serviceOther,
          },
        },
      });

      throwOnOperationInfoHmis(
        result.data?.createHmisNoteServiceRequest,
        'A service could not be attached.',
      );
    }

    for (const o of toDeleteOther) {
      const result = await deleteService({
        variables: {
          data: {
            clientHmisId,
            serviceRequestId: o.serviceRequestId,
            noteHmisId,
          },
        },
      });

      throwOnOperationInfoHmis(
        result.data?.removeHmisNoteServiceRequest,
        'A service could not be removed.',
      );
    }
  }

  return { applyLocation, applyServices, applyTasks };
}
