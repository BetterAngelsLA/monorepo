import { HmisClientProfileType } from '@monorepo/ba-platform/types';
import { HmisDirectClientSearchItem } from '../api';

/**
 * Map a Clarity client search item to the shape `ClientCardHmis` expects.
 *
 * `hmisId` drives the authenticated photo-thumb endpoint, so it maps from the
 * Clarity `id`.
 *
 * TODO: `HmisClientProfileType` is the BA GraphQL type; we cast because the
 * card only consumes this subset. Replace with a dedicated card type when one
 * exists.
 */
/**
 * Clarity's search response can omit `age` even though the field is requested —
 * their own client list falls back to computing it from `birth_date ?? dob`
 * when the value is not present. Do the same rather than rendering an empty
 * pair of parentheses on the card.
 */
const deriveAge = (birthDate?: string | null): number | null => {
  if (!birthDate) return null;

  // A bare `YYYY-MM-DD` is a calendar date, but `new Date()` reads it as UTC
  // midnight; in any negative-offset zone the local getters below would then
  // see the previous day and report an age one year low around the birthday.
  const dob = /^\d{4}-\d{2}-\d{2}$/.test(birthDate)
    ? new Date(`${birthDate}T00:00:00`)
    : new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return null;

  const now = new Date();
  let years = now.getFullYear() - dob.getFullYear();
  const beforeBirthday =
    now.getMonth() < dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());

  if (beforeBirthday) years -= 1;

  return years >= 0 ? years : null;
};

export const clientSearchItemToHmisClientProfileType = (
  item: HmisDirectClientSearchItem,
): HmisClientProfileType =>
  ({
    __typename: 'HmisClientProfileType',
    id: String(item.id),
    hmisId: String(item.id),
    firstName: item.first_name ?? null,
    lastName: item.last_name ?? null,
    alias: item.alias ?? null,
    birthDate: item.birth_date ?? item.dob ?? null,
    age: item.age ?? deriveAge(item.birth_date ?? item.dob),
    nameSuffix: item.name_suffix ?? null,
    uniqueIdentifier: item.unique_identifier ?? null,
  }) as unknown as HmisClientProfileType;
