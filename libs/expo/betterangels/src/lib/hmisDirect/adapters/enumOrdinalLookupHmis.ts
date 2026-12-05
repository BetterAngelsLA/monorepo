import {
  HmisDobQualityEnum,
  HmisGenderEnum,
  HmisNameQualityEnum,
  HmisRaceEnum,
  HmisSsnQualityEnum,
  HmisSuffixEnum,
  HmisVeteranStatusEnum,
} from '@monorepo/ba-platform/types';
import {
  dobQualityOrdinalToEnumNameHmisDirect,
  genderOrdinalToEnumNameHmisDirect,
  nameQualityOrdinalToEnumNameHmisDirect,
  raceOrdinalToEnumNameHmisDirect,
  ssnQualityOrdinalToEnumNameHmisDirect,
  suffixOrdinalToEnumNameHmisDirect,
  veteranOrdinalToEnumNameHmisDirect,
} from './enumOrdinalMapsHmis';

/**
 * The reverse of the read-path maps: app enum name -> Clarity's ordinal.
 *
 * Clarity's write endpoints take the ordinals (1 = full name reported, 9 =
 * client prefers not to answer, …), while the app works in enum names. Sending a name where Clarity expects an ordinal is rejected as
 * "Quality of Name is invalid", so every write goes through these.
 */
export type TEnumToOrdinal<T extends string> = Partial<Record<T, number>>;

const invert = <T extends string>(
  map: Partial<Record<number, T>>,
): TEnumToOrdinal<T> => {
  const inverted: TEnumToOrdinal<T> = {};

  for (const [ordinal, name] of Object.entries(map)) {
    if (name != null) {
      inverted[name as T] = Number(ordinal);
    }
  }

  return inverted;
};

export const nameQualityToOrdinal: TEnumToOrdinal<HmisNameQualityEnum> = invert(
  nameQualityOrdinalToEnumNameHmisDirect,
);

export const dobQualityToOrdinal: TEnumToOrdinal<HmisDobQualityEnum> = invert(
  dobQualityOrdinalToEnumNameHmisDirect,
);

export const ssnQualityToOrdinal: TEnumToOrdinal<HmisSsnQualityEnum> = invert(
  ssnQualityOrdinalToEnumNameHmisDirect,
);

export const suffixToOrdinal: TEnumToOrdinal<HmisSuffixEnum> = invert(
  suffixOrdinalToEnumNameHmisDirect,
);

export const veteranToOrdinal: TEnumToOrdinal<HmisVeteranStatusEnum> = invert(
  veteranOrdinalToEnumNameHmisDirect,
);

export const genderToOrdinal: TEnumToOrdinal<HmisGenderEnum> = invert(
  genderOrdinalToEnumNameHmisDirect,
);

export const raceToOrdinal: TEnumToOrdinal<HmisRaceEnum> = invert(
  raceOrdinalToEnumNameHmisDirect,
);

/** A single enum name as Clarity's ordinal, or undefined when unset. */
export const ordinal = <T extends string>(
  map: TEnumToOrdinal<T>,
  value: T | null | undefined,
): number | undefined => (value ? map[value] : undefined);

/** A list of enum names as Clarity's ordinals, dropping anything unknown. */
export const ordinals = <T extends string>(
  map: TEnumToOrdinal<T>,
  values: T[] | null | undefined,
): number[] =>
  (values ?? [])
    .map((value) => map[value])
    .filter((value): value is number => value != null);

/**
 * A string that is already one of `values`, or `null` when it is not.
 *
 * Clarity's search response returns enum names, not ordinals; this keeps the
 * unknown case out of the view model instead of casting it in.
 */
export function enumNameHmis<T extends string>(
  values: Record<string, string>,
  value: string | null | undefined,
): T | null {
  if (!value) return null;

  return (Object.values(values) as string[]).includes(value)
    ? (value as T)
    : null;
}
