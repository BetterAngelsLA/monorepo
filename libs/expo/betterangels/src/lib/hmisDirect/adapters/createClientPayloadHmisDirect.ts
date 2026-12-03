import type {
  HmisNameQualityEnum,
  HmisSuffixEnum,
} from '@monorepo/ba-platform/types';
import { CLIENT_DETAIL_FIELDS_DEFAULT } from '../api/constants';
import {
  nameQualityToOrdinal,
  ordinal,
  suffixToOrdinal,
} from './enumOrdinalLookupHmisDirect';

/**
 * The body Clarity expects when a client is created from the device.
 *
 * `name_quality` and `name_suffix` are ordinals, not GraphQL enum names: the
 * form works in names ("FULL", "NO_ANSWER") and Clarity rejects anything but
 * the ordinal with "Quality of Name is invalid". The remaining fields are the
 * defaults the retired backend bridge sent, which Clarity accepts for a client
 * with no supplementary answers.
 */
export type TCreateClientPayloadHmisDirectInput = {
  firstName: string;
  lastName: string;
  nameMiddle?: string | null;
  nameQuality?: HmisNameQualityEnum | null;
  alias?: string | null;
  nameSuffix?: HmisSuffixEnum | null;
};

export type TCreateClientPayloadHmisDirect = {
  client: Record<string, unknown>;
  screenValues: Record<string, unknown>;
  fields: string;
};

/** HUD 99: data not collected. */
const NOT_COLLECTED = 99;

export function createClientPayloadHmisDirect(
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
      dob_quality: NOT_COLLECTED,
      ssn_quality: NOT_COLLECTED,
    },
    screenValues: {
      alias: input.alias ?? null,
      gender: [NOT_COLLECTED],
      name_middle: input.nameMiddle ?? null,
      name_suffix: ordinal(suffixToOrdinal, input.nameSuffix) ?? 9,
      race_ethnicity: [NOT_COLLECTED],
      veteran: NOT_COLLECTED,
    },
    fields: CLIENT_DETAIL_FIELDS_DEFAULT.join(','),
  };
}
