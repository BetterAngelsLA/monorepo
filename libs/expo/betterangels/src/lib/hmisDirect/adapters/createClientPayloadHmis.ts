import type {
  HmisNameQualityEnum,
  HmisSuffixEnum,
} from '@monorepo/ba-platform/types';
import type { TCreateClientPayloadHmisDirect } from '../api';
import { HUD_NOT_COLLECTED } from './constantsHmis';
import {
  nameQualityToOrdinal,
  ordinal,
  suffixToOrdinal,
} from './enumOrdinalLookupHmis';

/**
 * The body Clarity expects when a client is created from the device.
 *
 * `name_quality` and `name_suffix` are ordinals, not enum names: the
 * form works in names ("FULL", "NO_ANSWER") and Clarity rejects anything but
 * the ordinal with "Quality of Name is invalid". The remaining fields are the
 * defaults Clarity accepts for a client with no supplementary answers.
 */
export type TCreateClientPayloadHmisDirectInput = {
  firstName: string;
  lastName: string;
  nameMiddle?: string | null;
  nameQuality?: HmisNameQualityEnum | null;
  alias?: string | null;
  nameSuffix?: HmisSuffixEnum | null;
};

export function createClientPayload(
  input: TCreateClientPayloadHmisDirectInput,
): TCreateClientPayloadHmisDirect {
  return {
    client: {
      first_name: input.firstName,
      last_name: input.lastName,
      ssn3: 'xxxx',
      // Without a quality Clarity still needs a valid ordinal for the name it
      // was given, and 2 ("partial, street name, or code name reported") is the
      // same fallback the edit form uses.
      name_quality: ordinal(nameQualityToOrdinal, input.nameQuality) ?? 2,
      dob_quality: HUD_NOT_COLLECTED,
      ssn_quality: HUD_NOT_COLLECTED,
    },
    screenValues: {
      alias: input.alias ?? null,
      gender: [HUD_NOT_COLLECTED],
      name_middle: input.nameMiddle ?? null,
      name_suffix: ordinal(suffixToOrdinal, input.nameSuffix) ?? 9,
      race_ethnicity: [HUD_NOT_COLLECTED],
      veteran: HUD_NOT_COLLECTED,
    },
    // Only the id is read back; asking for the profile would put SSNs in a
    // response nobody uses.
    fields: 'id',
  };
}
