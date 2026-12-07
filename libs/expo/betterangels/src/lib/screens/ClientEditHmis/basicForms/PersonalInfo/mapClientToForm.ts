import { parseDateString } from '@monorepo/shared/scalars';
import { THmisClientProfile } from '../../../../apollo';
import {
  personalInfoFormEmptyState as emptyState,
  type TPersonalInfoFormSchema,
} from './formSchema';

export function mapClientToPersonalInfoSchema(
  client: THmisClientProfile,
): TPersonalInfoFormSchema {
  const { birthDate, dobQuality, veteran } = client;

  const mappedBirthDate =
    parseDateString(birthDate ?? undefined) ?? emptyState.birthDate;

  return {
    birthDate: mappedBirthDate,
    dobQuality: dobQuality ?? emptyState.dobQuality,
    veteran: veteran ?? emptyState.veteran,
  };
}
