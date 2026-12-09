import type { THmisClientUpdateInput } from '@monorepo/ba-platform/types';
import type { TUpdateClientPayloadHmisDirect } from '../api';
import {
  dobQualityToOrdinal,
  genderToOrdinal,
  nameQualityToOrdinal,
  ordinal,
  ssnQualityToOrdinal,
  ordinals,
  raceToOrdinal,
  suffixToOrdinal,
  veteranToOrdinal,
} from './enumOrdinalLookupHmis';

type TField = {
  /** The key Clarity's write body uses. */
  to: string;
  value: (input: THmisClientUpdateInput) => unknown;
};

type TFieldTable = Record<string, TField>;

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

const CLIENT_FIELDS = {
  firstName: { to: 'first_name', value: (i) => i.firstName ?? undefined },
  lastName: { to: 'last_name', value: (i) => i.lastName ?? undefined },
  birthDate: { to: 'birth_date', value: (i) => formatDate(i.birthDate) },
  dobQuality: {
    to: 'dob_quality',
    value: (i) => ordinal(dobQualityToOrdinal, i.dobQuality),
  },
  nameQuality: {
    to: 'name_quality',
    value: (i) => ordinal(nameQualityToOrdinal, i.nameQuality),
  },
  ssn1: { to: 'ssn1', value: (i) => i.ssn1 ?? undefined },
  ssn2: { to: 'ssn2', value: (i) => i.ssn2 ?? undefined },
  ssn3: { to: 'ssn3', value: (i) => i.ssn3 ?? undefined },
  ssnQuality: {
    to: 'ssn_quality',
    value: (i) => ordinal(ssnQualityToOrdinal, i.ssnQuality),
  },
} satisfies TFieldTable;

const SCREEN_FIELDS = {
  // Clarity treats the alias as a screen answer, not a client column.
  alias: { to: 'alias', value: (i) => i.alias ?? undefined },
  gender: {
    to: 'gender',
    value: (i) => ordinals(genderToOrdinal, i.gender),
  },
  genderIdentityText: {
    to: 'gender_identity_text',
    value: (i) => i.genderIdentityText,
  },
  nameMiddle: { to: 'name_middle', value: (i) => i.nameMiddle },
  nameSuffix: {
    to: 'name_suffix',
    value: (i) => ordinal(suffixToOrdinal, i.nameSuffix),
  },
  raceEthnicity: {
    to: 'race_ethnicity',
    value: (i) => ordinals(raceToOrdinal, i.raceEthnicity),
  },
  additionalRaceEthnicityDetail: {
    to: 'additional_race_ethnicity_detail',
    value: (i) => i.additionalRaceEthnicityDetail,
  },
  veteran: {
    to: 'veteran',
    value: (i) => ordinal(veteranToOrdinal, i.veteran),
  },
} satisfies TFieldTable;

/**
 * The fields this adapter sends to Clarity. A section that edits none of them
 * has nothing to save there, and must not send a no-op replace.
 *
 * Derived from the tables above so a field cannot be added to the body without
 * also being recognised as owned (the drift a hand-kept list invites).
 */
export const CLARITY_OWNED_UPDATE_FIELDS = [
  ...Object.keys(CLIENT_FIELDS),
  ...Object.keys(SCREEN_FIELDS),
] as (keyof THmisClientUpdateInput)[];

export function hasClarityOwnedFields(
  values: Record<string, unknown>,
): boolean {
  return CLARITY_OWNED_UPDATE_FIELDS.some(
    (field) => values[field] !== undefined,
  );
}

function buildBody(
  fields: TFieldTable,
  input: THmisClientUpdateInput,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};

  for (const { to, value } of Object.values(fields)) {
    const fieldValue = value(input);

    if (fieldValue !== undefined) {
      body[to] = fieldValue;
    }
  }

  return body;
}

export function updateClientPayloadHmis(
  input: THmisClientUpdateInput,
): TUpdateClientPayloadHmisDirect {
  return {
    client: buildBody(CLIENT_FIELDS, input),
    screenValues: buildBody(SCREEN_FIELDS, input),
  };
}
