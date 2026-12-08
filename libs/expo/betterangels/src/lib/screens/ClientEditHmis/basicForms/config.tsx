import { ClientProfileSectionEnum } from '../../../screenRouting';
import { TFormSectionKeyHmis, TSectionConfigRecord } from '../types';
import {
  DemographicInfoFormHmis,
  DemographicInfoFormSchema,
  demographicInfoFormEmptyState,
  mapClientToDemographicSchema,
} from './DemographicInfo';
import { DemographicInfoFormSchemaOut } from './DemographicInfo/formSchema';
import {
  FullNameFormHmis,
  FullNameFormSchema,
  fullNameFormEmptyState,
  mapClientToFullNameSchema,
} from './FullName';
import {
  PersonalInfoFormHmis,
  PersonalInfoFormSchema,
  PersonalInfoFormSchemaOut,
  mapClientToPersonalInfoSchema,
  personalInfoFormEmptyState,
} from './PersonalInfo';

export const formConfigHmis = {
  [ClientProfileSectionEnum.FullName]: {
    title: 'Edit Full Name',
    Form: FullNameFormHmis,
    schema: FullNameFormSchema,
    schemaOutput: FullNameFormSchema,
    emptyState: fullNameFormEmptyState,
    dataMapper: mapClientToFullNameSchema,
  },
  [ClientProfileSectionEnum.Demographic]: {
    title: 'Edit Demographic Info',
    Form: DemographicInfoFormHmis,
    schema: DemographicInfoFormSchema,
    schemaOutput: DemographicInfoFormSchemaOut,
    emptyState: demographicInfoFormEmptyState,
    dataMapper: mapClientToDemographicSchema,
  },
  [ClientProfileSectionEnum.PersonalInfo]: {
    title: 'Edit Personal Info',
    Form: PersonalInfoFormHmis,
    schema: PersonalInfoFormSchema,
    schemaOutput: PersonalInfoFormSchemaOut,
    emptyState: personalInfoFormEmptyState,
    dataMapper: mapClientToPersonalInfoSchema,
  },} as const satisfies Partial<
  Record<ClientProfileSectionEnum, TSectionConfigRecord>
>;

export function parseAsSectionKeyHmis(
  value: unknown,
): TFormSectionKeyHmis | null {
  if (typeof value === 'string' && value in formConfigHmis) {
    return value as TFormSectionKeyHmis;
  }

  return null;
}
