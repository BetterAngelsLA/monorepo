import { THmisClientProfile } from '@monorepo/ba-platform/types';
import { differenceInYears } from 'date-fns';
import { isoToDateSafe } from '@monorepo/shared/scalars';
import { HmisDirectClientSearchItem } from '../api';
import {
  mapOrdinalToEnumNameHmisDirect,
  suffixOrdinalToEnumNameHmisDirect,
} from './enumOrdinalMapsHmis';

/**
 * Map a Clarity client search item to the shape `ClientCardHmis` expects.
 *
 * `hmisId` drives the authenticated photo-thumb endpoint, so it maps from the
 * Clarity `id`.
 */
/**
 * Clarity's search response can omit `age` even though the field is requested —
 * their own client list falls back to computing it from `birth_date ?? dob`
 * when the value is not present. Do the same rather than rendering an empty
 * pair of parentheses on the card.
 */
const deriveAge = (birthDate?: string | null): number | null => {
  const dob = isoToDateSafe(birthDate);

  if (!dob) return null;

  const years = differenceInYears(new Date(), dob);

  return years >= 0 ? years : null;
};

export const clientSearchItemToHmisClientProfile = (
  item: HmisDirectClientSearchItem,
): THmisClientProfile => ({
  id: String(item.id),
  hmisId: String(item.id),
  firstName: item.first_name ?? null,
  lastName: item.last_name ?? null,
  alias: item.alias ?? null,
  hasPhoto: Boolean(item.image),
  birthDate: item.birth_date ?? item.dob ?? null,
  age: item.age ?? deriveAge(item.birth_date ?? item.dob),
  // The search row carries the same ordinal as the detail payload; the mapper
  // also accepts a name in case a host returns the label.
  nameSuffix: mapOrdinalToEnumNameHmisDirect(
    suffixOrdinalToEnumNameHmisDirect,
    item.name_suffix,
  ),
  uniqueIdentifier: item.unique_identifier ?? null,
});
