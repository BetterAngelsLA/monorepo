import type { THmisClientProfile } from '@monorepo/ba-platform/types';
import { HmisDirectClientDetail } from '../api';
import {
  dobQualityOrdinalToEnumNameHmisDirect,
  genderOrdinalToEnumNameHmisDirect,
  mapOrdinalListToEnumNamesHmisDirect,
  mapOrdinalToEnumNameHmisDirect,
  nameQualityOrdinalToEnumNameHmisDirect,
  ssnQualityOrdinalToEnumNameHmisDirect,
  raceOrdinalToEnumNameHmisDirect,
  suffixOrdinalToEnumNameHmisDirect,
  veteranOrdinalToEnumNameHmisDirect,
} from './enumOrdinalMapsHmis';

/**
 * Map a Clarity client detail payload to the shape the HMIS UI components
 * (`ClientProfileHeaderHmis`, profile cards) expect.
 *
 * Same cast pattern as `clientSearchItemToHmisClientProfile`: only the
 * subset the rendered components consume is mapped. BA-only fields (CA ID,
 * living situation, pronouns, …) don't exist in Clarity and stay unset.
 * Enum ordinals are converted to the enum names the display maps key on.
 */
export const clientDetailToHmisClientProfile = (
  detail: HmisDirectClientDetail,
): THmisClientProfile => {
  const sub = detail.screenValues ?? {};

  return {
    id: String(detail.id),
    hmisId: String(detail.id),
    uniqueIdentifier: detail.unique_identifier ?? null,
    firstName: detail.first_name ?? null,
    lastName: detail.last_name ?? null,
    alias: detail.alias ?? null,
    birthDate: detail.birth_date ?? null,
    nameQuality: mapOrdinalToEnumNameHmisDirect(
      nameQualityOrdinalToEnumNameHmisDirect,
      detail.name_quality,
    ),
    dobQuality: mapOrdinalToEnumNameHmisDirect(
      dobQualityOrdinalToEnumNameHmisDirect,
      detail.dob_quality,
    ),
    personalId: detail.personal_id ?? null,
    ssn1: detail.ssn1 ?? null,
    ssn2: detail.ssn2 ?? null,
    ssn3: detail.ssn3 ?? null,
    // `createClientPayloadHmis` writes `ssn3: 'xxxx'` for "not collected";
    // only mask when an actual digit is present.
    ssn: [detail.ssn1, detail.ssn2, detail.ssn3].some((part) =>
      /\d/.test(part ?? ''),
    )
      ? '***-**-****'
      : null,
    ssnQuality: mapOrdinalToEnumNameHmisDirect(
      ssnQualityOrdinalToEnumNameHmisDirect,
      detail.ssn_quality,
    ),
    nameMiddle: sub.name_middle ?? detail.name_middle ?? null,
    nameSuffix: mapOrdinalToEnumNameHmisDirect(
      suffixOrdinalToEnumNameHmisDirect,
      sub.name_suffix ?? detail.name_suffix,
    ),
    age: sub.age ?? detail.age ?? null,
    gender: mapOrdinalListToEnumNamesHmisDirect(
      genderOrdinalToEnumNameHmisDirect,
      sub.gender ?? detail.gender,
    ),
    genderIdentityText:
      sub.gender_identity_text ?? detail.gender_identity_text ?? null,
    raceEthnicity: mapOrdinalListToEnumNamesHmisDirect(
      raceOrdinalToEnumNameHmisDirect,
      sub.race_ethnicity ?? detail.race_ethnicity,
    ),
    additionalRaceEthnicityDetail:
      sub.additional_race_ethnicity_detail ??
      detail.additional_race_ethnicity_detail ??
      null,
    veteran: mapOrdinalToEnumNameHmisDirect(
      veteranOrdinalToEnumNameHmisDirect,
      sub.veteran ?? detail.veteran,
    ),
  };
};
