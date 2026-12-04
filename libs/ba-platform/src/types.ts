import type {
  AdaAccommodationEnum,
  DjangoImageType,
  EyeColorEnum,
  HairColorEnum,
  LanguageEnum,
  LivingSituationEnum,
  MaritalStatusEnum,
  Maybe,
  PhoneNumberType,
  PreferredCommunicationEnum,
  PronounEnum,
  Scalars,
  UserType,
} from './lib/apollo/graphql/__generated__/types';

export * from './lib/apollo/graphql/__generated__/types';

/**
 * The HMIS enums the client screens read.
 *
 * These were generated from the backend schema, but the HMIS client profile is
 * no longer a BetterAngels type — Clarity returns ordinal codes and these names
 * are what the display maps key on. Declared here so the app owns them, matching
 * `HmisClientProfileType` below.
 */
export enum HmisDobQualityEnum {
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

export enum HmisSsnQualityEnum {
  DontKnow = 'DONT_KNOW',
  Full = 'FULL',
  NotCollected = 'NOT_COLLECTED',
  NoAnswer = 'NO_ANSWER',
  Partial = 'PARTIAL',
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
 * What the HMIS client screens render.
 *
 * Deliberately not a GraphQL type any more: the client's profile lives in
 * Clarity, and this is the view model `clientDetailToHmisClientProfileType` and
 * `clientSearchItemToHmisClientProfileType` build from Clarity's payload. The
 * field names are kept as they were so the existing cards and forms read the
 * same object.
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
  ssn1?: string | null;
  ssn2?: string | null;
  ssn3?: string | null;
  ssnQuality?: HmisSsnQualityEnum | null;
  gender: HmisGenderEnum[];
  genderIdentityText: string;
  nameMiddle: string;
  nameSuffix: HmisSuffixEnum;
  raceEthnicity: HmisRaceEnum[];
  additionalRaceEthnicityDetail: string;
  veteran: HmisVeteranStatusEnum;
};

export type HmisClientProfileType = {
  __typename: 'HmisClientProfileType';
  adaAccommodation?: Maybe<Array<AdaAccommodationEnum>>;
  addedDate?: Maybe<Scalars['DateTime']['output']>;
  additionalRaceEthnicityDetail?: Maybe<Scalars['String']['output']>;
  address?: Maybe<Scalars['String']['output']>;
  age?: Maybe<Scalars['Int']['output']>;
  alias?: Maybe<Scalars['String']['output']>;
  birthDate?: Maybe<Scalars['Date']['output']>;
  californiaId?: Maybe<Scalars['String']['output']>;
  createdBy?: Maybe<UserType>;
  dobQuality?: Maybe<HmisDobQualityEnum>;
  email?: Maybe<Scalars['NonBlankString']['output']>;
  eyeColor?: Maybe<EyeColorEnum>;
  firstName?: Maybe<Scalars['NonBlankString']['output']>;
  gender?: Maybe<Array<HmisGenderEnum>>;
  genderIdentityText?: Maybe<Scalars['String']['output']>;
  hairColor?: Maybe<HairColorEnum>;
  heightInInches?: Maybe<Scalars['Float']['output']>;
  hmisId?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  importantNotes?: Maybe<Scalars['String']['output']>;
  lastName?: Maybe<Scalars['NonBlankString']['output']>;
  lastUpdated?: Maybe<Scalars['DateTime']['output']>;
  livingSituation?: Maybe<LivingSituationEnum>;
  mailingAddress?: Maybe<Scalars['String']['output']>;
  maritalStatus?: Maybe<MaritalStatusEnum>;
  nameMiddle?: Maybe<Scalars['NonBlankString']['output']>;
  nameQuality?: Maybe<HmisNameQualityEnum>;
  nameSuffix?: Maybe<HmisSuffixEnum>;
  personalId?: Maybe<Scalars['String']['output']>;
  phoneNumbers?: Maybe<Array<PhoneNumberType>>;
  physicalDescription?: Maybe<Scalars['String']['output']>;
  placeOfBirth?: Maybe<Scalars['String']['output']>;
  preferredCommunication?: Maybe<Array<PreferredCommunicationEnum>>;
  preferredLanguage?: Maybe<LanguageEnum>;
  profilePhoto?: Maybe<DjangoImageType>;
  pronouns?: Maybe<PronounEnum>;
  pronounsOther?: Maybe<Scalars['String']['output']>;
  raceEthnicity?: Maybe<Array<HmisRaceEnum>>;
  residenceAddress?: Maybe<Scalars['String']['output']>;
  residenceGeolocation?: Maybe<Scalars['Point']['output']>;
  spokenLanguages?: Maybe<Array<LanguageEnum>>;
  ssn1?: Maybe<Scalars['String']['output']>;
  ssn2?: Maybe<Scalars['String']['output']>;
  ssn3?: Maybe<Scalars['String']['output']>;
  ssnQuality?: Maybe<HmisSsnQualityEnum>;
  unhousedStartDate?: Maybe<Scalars['Date']['output']>;
  uniqueIdentifier?: Maybe<Scalars['String']['output']>;
  veteran?: Maybe<HmisVeteranStatusEnum>;
};
