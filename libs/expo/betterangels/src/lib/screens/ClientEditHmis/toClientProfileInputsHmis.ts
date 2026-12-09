import type { THmisClientUpdateInput } from '@monorepo/ba-platform/types';
import { THmisClientProfile } from '../../apollo';
import {
  FALLBACK_DOB_DATA_QUALITY,
  FALLBACK_GENDER,
  FALLBACK_NAME_DATA_QUALITY,
  FALLBACK_NAME_SUFFIX,
  FALLBACK_RACE_ETHNICITY,
  FALLBACK_VETERAN_STATUS,
} from './constants';

function firstNonEmptyArray<T>(
  ...candidates: (T[] | null | undefined)[]
): T[] | undefined {
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      return candidate;
    }
  }

  return undefined;
}

/**
 * The complete update body for one section's changes.
 *
 * Clarity has no PATCH, and a field left out of the request can be cleared
 * rather than left alone. So the body starts from the client as Clarity
 * returned it and overlays only the values the section edits: editing a
 * demographic can never blank a name, its quality, or an SSN.
 *
 * The section forms still only carry what they show; the merge is what makes
 * a partial edit safe to send as a full body.
 */
export function toUpdateClientProfileInputHmis(
  client: THmisClientProfile,
  inputs: Partial<THmisClientUpdateInput>,
): THmisClientUpdateInput {
  return {
    // Overlaid from the form, then from the client, then the HUD default.
    firstName: inputs.firstName ?? client.firstName ?? '',
    lastName: inputs.lastName ?? client.lastName ?? '',
    // An edited (even empty) alias wins: `??` would keep the stored alias
    // when the form clears it to null.
    alias: 'alias' in inputs ? (inputs.alias ?? '') : (client.alias ?? ''),
    // `null` is the user clearing the date; only `undefined` means "not
    // edited", so a cleared date must not fall back to the client's.
    birthDate:
      inputs.birthDate !== undefined
        ? inputs.birthDate
        : (client.birthDate ?? null),
    dobQuality: inputs.dobQuality ?? client.dobQuality ?? FALLBACK_DOB_DATA_QUALITY,
    nameQuality:
      inputs.nameQuality ?? client.nameQuality ?? FALLBACK_NAME_DATA_QUALITY,
    // Preserve the SSN columns when another section is saved. The card shows
    // only the mask; these raw parts never leave the edit request.
    ssn1: inputs.ssn1 ?? client.ssn1 ?? undefined,
    ssn2: inputs.ssn2 ?? client.ssn2 ?? undefined,
    ssn3: inputs.ssn3 ?? client.ssn3 ?? undefined,
    ssnQuality: inputs.ssnQuality ?? client.ssnQuality ?? undefined,
    // Screen answers Clarity clears when a request omits them.
    gender: firstNonEmptyArray(inputs.gender, client.gender) ?? [FALLBACK_GENDER],
    raceEthnicity:
      firstNonEmptyArray(inputs.raceEthnicity, client.raceEthnicity) ?? [
        FALLBACK_RACE_ETHNICITY,
      ],
    nameSuffix: inputs.nameSuffix ?? client.nameSuffix ?? FALLBACK_NAME_SUFFIX,
    // "Select none" sends null; `??` would keep the stored answer and the
    // cleared status would reappear after saving.
    veteran: 'veteran' in inputs ? (inputs.veteran ?? null) : (client.veteran ?? FALLBACK_VETERAN_STATUS),
    // Omitted rather than blanked when Clarity did not return them: sending ''
    // would clear an answer this section never showed.
    nameMiddle: inputs.nameMiddle ?? client.nameMiddle ?? undefined,
    genderIdentityText:
      inputs.genderIdentityText ?? client.genderIdentityText ?? undefined,
    additionalRaceEthnicityDetail:
      inputs.additionalRaceEthnicityDetail ??
      client.additionalRaceEthnicityDetail ??
      undefined,
  };
}
