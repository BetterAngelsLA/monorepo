import type { THmisClientUpdateInput } from '@monorepo/ba-platform/types';
import { CLIENT_DETAIL_FIELDS_DEFAULT } from '../api/constants';
import {
  dobQualityOrdinalToEnumNameHmisDirect,
  genderOrdinalToEnumNameHmisDirect,
  nameQualityOrdinalToEnumNameHmisDirect,
  raceOrdinalToEnumNameHmisDirect,
  ssnQualityOrdinalToEnumNameHmisDirect,
  suffixOrdinalToEnumNameHmisDirect,
  veteranOrdinalToEnumNameHmisDirect,
} from './enumOrdinalMapsHmisDirect';

/**
 * Clarity's client update body: plain columns under `client`, screen-question
 * answers under `screenValues`, and the `fields` to return.
 *
 * Mirrors the envelope the retired backend bridge built (`update_client`),
 * which is why the ordinals come from the same maps the read path inverts.
 */
export type TUpdateClientPayloadHmisDirect = {
  client: Record<string, unknown>;
  screenValues: Record<string, unknown>;
  fields: string;
};

const invert = <T extends string>(
  map: Partial<Record<number, T>>,
): Partial<Record<T, number>> => {
  const inverted: Partial<Record<T, number>> = {};

  for (const [ordinal, name] of Object.entries(map)) {
    if (name != null) {
      inverted[name as T] = Number(ordinal);
    }
  }

  return inverted;
};

const nameQualityToOrdinal = invert(nameQualityOrdinalToEnumNameHmisDirect);
const dobQualityToOrdinal = invert(dobQualityOrdinalToEnumNameHmisDirect);
const ssnQualityToOrdinal = invert(ssnQualityOrdinalToEnumNameHmisDirect);
const suffixToOrdinal = invert(suffixOrdinalToEnumNameHmisDirect);
const veteranToOrdinal = invert(veteranOrdinalToEnumNameHmisDirect);
const genderToOrdinal = invert(genderOrdinalToEnumNameHmisDirect);
const raceToOrdinal = invert(raceOrdinalToEnumNameHmisDirect);

type TOrdinalMap<T extends string> = Partial<Record<T, number>>;

const ordinal = <T extends string>(
  map: TOrdinalMap<T>,
  value: T | null | undefined,
): number | undefined => (value ? map[value] : undefined);

const ordinals = <T extends string>(
  map: TOrdinalMap<T>,
  values: T[] | null | undefined,
): number[] =>
  (values ?? [])
    .map((value) => map[value])
    .filter((value): value is number => value != null);

const assigned = <K extends string>(
  target: Record<string, unknown>,
  key: K,
  value: unknown,
): void => {
  if (value !== undefined) {
    target[key] = value;
  }
};

/** `YYYY-MM-DD`, which is what Clarity stores for a date of birth. */
const formatDate = (value: string | null | undefined): string | undefined => {
  if (!value) return undefined;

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
