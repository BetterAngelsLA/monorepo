export * from './lib/apollo/graphql/__generated__/types';

/**
 * The HMIS enums the client screens read.
 *
 * These were generated from the backend schema, but the HMIS client profile is
 * no longer a BetterAngels type — Clarity returns ordinal codes and these names
 * are what the display maps key on. Declared here so the app owns them, matching
 * `THmisClientProfile` below.
 */
export enum HmisDobQualityEnum {
  DontKnow = 'DONT_KNOW',
  Full = 'FULL',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  Partial = 'PARTIAL',
}

export enum HmisSsnQualityEnum {
  DontKnow = 'DONT_KNOW',
  Full = 'FULL',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  Partial = 'PARTIAL',
}

export enum HmisGenderEnum {
  Different = 'DIFFERENT',
  DontKnow = 'DONT_KNOW',
  ManBoy = 'MAN_BOY',
  NonBinary = 'NON_BINARY',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  Questioning = 'QUESTIONING',
  Specific = 'SPECIFIC',
  Transgender = 'TRANSGENDER',
  WomanGirl = 'WOMAN_GIRL',
}

export enum HmisNameQualityEnum {
  DontKnow = 'DONT_KNOW',
  Full = 'FULL',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  Partial = 'PARTIAL',
}

export enum HmisRaceEnum {
  Asian = 'ASIAN',
  Black = 'BLACK',
  DontKnow = 'DONT_KNOW',
  Hispanic = 'HISPANIC',
  Indigenous = 'INDIGENOUS',
  MiddleEastern = 'MIDDLE_EASTERN',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  PacificIslander = 'PACIFIC_ISLANDER',
  White = 'WHITE',
}

export enum HmisSuffixEnum {
  DontKnow = 'DONT_KNOW',
  Fifth = 'FIFTH',
  First = 'FIRST',
  Fourth = 'FOURTH',
  Jr = 'JR',
  NoAnswer = 'NO_ANSWER',
  Second = 'SECOND',
  Sixth = 'SIXTH',
  Sr = 'SR',
  Third = 'THIRD',
}

export enum HmisVeteranStatusEnum {
  DontKnow = 'DONT_KNOW',
  No = 'NO',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  Yes = 'YES',
}

/**
 * What an HMIS client section form can change, in the app's own terms.
 *
 * The client lives in Clarity, so there is no GraphQL input to type this
 * against any more; `updateClientPayloadHmis` turns it into Clarity's
 * `client` / `screenValues` envelope.
 */
/**
 * What an HMIS client section form can change, in the app's own terms.
 *
 * The client lives in Clarity, so there is no GraphQL input to type this
 * against any more; `updateClientPayloadHmis` turns it into Clarity's
 * `client` / `screenValues` envelope.
 */
export type THmisClientUpdateInput = {
  firstName?: string | null;
  lastName?: string | null;
  alias?: string | null;
  birthDate?: string | null;
  dobQuality?: HmisDobQualityEnum | null;
  nameQuality?: HmisNameQualityEnum | null;
  gender?: HmisGenderEnum[] | null;
  genderIdentityText?: string | null;
  nameMiddle?: string | null;
  nameSuffix?: HmisSuffixEnum | null;
  raceEthnicity?: HmisRaceEnum[] | null;
  additionalRaceEthnicityDetail?: string | null;
  veteran?: HmisVeteranStatusEnum | null;
  ssn1?: string | null;
  ssn2?: string | null;
  ssn3?: string | null;
  ssnQuality?: HmisSsnQualityEnum | null;
};

/**
 * What the HMIS client screens render.
 *
 * The client's profile lives in Clarity; this is the view model the adapters
 * build from Clarity's payload. It holds only fields Clarity owns — BetterAngels
 * fields have no value for an HMIS client, so they are not part of the type.
 */
export type THmisClientProfile = {
  id: string;
  hmisId: string;
  uniqueIdentifier?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  alias?: string | null;
  birthDate?: string | null;
  dobQuality?: HmisDobQualityEnum | null;
  nameQuality?: HmisNameQualityEnum | null;
  ssn?: string | null;
  ssnQuality?: HmisSsnQualityEnum | null;
  /** Raw Clarity parts, kept only to round-trip an edit of another section. */
  ssn1?: string | null;
  ssn2?: string | null;
  ssn3?: string | null;
  personalId?: string | null;
  nameMiddle?: string | null;
  nameSuffix?: HmisSuffixEnum | null;
  age?: number | null;
  gender?: HmisGenderEnum[] | null;
  genderIdentityText?: string | null;
  raceEthnicity?: HmisRaceEnum[] | null;
  additionalRaceEthnicityDetail?: string | null;
  veteran?: HmisVeteranStatusEnum | null;
};
