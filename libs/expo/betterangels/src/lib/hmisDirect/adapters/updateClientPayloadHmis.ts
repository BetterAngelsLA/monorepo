import type { THmisClientUpdateInput } from '@monorepo/ba-platform/types';
import { CLIENT_DETAIL_FIELDS_DEFAULT } from '../api/constants';
import {
  dobQualityToOrdinal,
  genderToOrdinal,
  nameQualityToOrdinal,
  ordinal,
  ordinals,
  raceToOrdinal,
  ssnQualityToOrdinal,
  suffixToOrdinal,
  veteranToOrdinal,
} from './enumOrdinalLookupHmis';

export type TUpdateClientPayloadHmisDirect = {
  client: Record<string, unknown>;
  screenValues: Record<string, unknown>;
  fields: string;
};

/**
 * The fields this adapter sends to Clarity. A section that edits none of them
 * has nothing to save there, and must not send a no-op replace.
 */
export const CLARITY_OWNED_UPDATE_FIELDS = [
  'firstName',
  'lastName',
  'alias',
  'birthDate',
  'dobQuality',
  'nameQuality',
  'ssn1',
  'ssn2',
  'ssn3',
  'ssnQuality',
  'gender',
  'genderIdentityText',
  'nameMiddle',
  'nameSuffix',
  'raceEthnicity',
  'additionalRaceEthnicityDetail',
  'veteran',
] as const satisfies readonly (keyof THmisClientUpdateInput)[];

export function hasClarityOwnedFields(
  values: Record<string, unknown>,
): boolean {
  return CLARITY_OWNED_UPDATE_FIELDS.some(
    (field) => values[field] !== undefined,
  );
}

const assigned = <K extends string>(
  target: Record<string, unknown>,
  key: K,
  value: unknown,
): void => {
  if (value !== undefined) {
    target[key] = value;
  }
};

/**
 * `YYYY-MM-DD`, which is what Clarity stores for a date of birth.
 *
 * `null` is an explicit clear and is sent as `null`; `undefined` means the
 * section did not touch the field and is omitted.
 */
const formatDate = (
  value: string | null | undefined,
): string | null | undefined => {
  if (value === null) return null;
  if (value === undefined || value === '') return undefined;

  const match = /^\d{4}-\d{2}-\d{2}/.exec(value);

  return match ? match[0] : undefined;
};

export function updateClientPayloadHmis(
  input: THmisClientUpdateInput,
): TUpdateClientPayloadHmisDirect {
  const client: Record<string, unknown> = {};
  const screenValues: Record<string, unknown> = {};

  // Plain columns.
  assigned(client, 'first_name', input.firstName ?? undefined);
  assigned(client, 'alias', input.alias ?? undefined);
  assigned(client, 'last_name', input.lastName ?? undefined);
  assigned(client, 'birth_date', formatDate(input.birthDate));
  assigned(client, 'dob_quality', ordinal(dobQualityToOrdinal, input.dobQuality));
  assigned(
    client,
    'name_quality',
    ordinal(nameQualityToOrdinal, input.nameQuality),
  );
  assigned(client, 'ssn1', input.ssn1 ?? undefined);
  assigned(client, 'ssn2', input.ssn2 ?? undefined);
  assigned(client, 'ssn3', input.ssn3 ?? undefined);
  assigned(
    client,
    'ssn_quality',
    ordinal(ssnQualityToOrdinal, input.ssnQuality),
  );

  // Screen-question answers.
  assigned(screenValues, 'gender', ordinals(genderToOrdinal, input.gender));
  assigned(screenValues, 'gender_identity_text', input.genderIdentityText);
  assigned(screenValues, 'name_middle', input.nameMiddle);
  assigned(screenValues, 'name_suffix', ordinal(suffixToOrdinal, input.nameSuffix));
  assigned(
    screenValues,
    'race_ethnicity',
    ordinals(raceToOrdinal, input.raceEthnicity),
  );
  assigned(
    screenValues,
    'additional_race_ethnicity_detail',
    input.additionalRaceEthnicityDetail,
  );
  assigned(screenValues, 'veteran', ordinal(veteranToOrdinal, input.veteran));

  return {
    client,
    screenValues,
    fields: CLIENT_DETAIL_FIELDS_DEFAULT.join(','),
  };
}
