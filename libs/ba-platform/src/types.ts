export * from './lib/apollo/graphql/__generated__/types';

import type {
  AdaAccommodationEnum,
  DjangoImageType,
  EyeColorEnum,
  HairColorEnum,
  HmisDobQualityEnum,
  HmisGenderEnum,
  HmisNameQualityEnum,
  HmisRaceEnum,
  HmisSsnQualityEnum,
  HmisSuffixEnum,
  HmisVeteranStatusEnum,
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

/**
 * What the HMIS client screens render.
 *
 * Deliberately not a GraphQL type any more: the client's profile lives in
 * Clarity, and this is the view model `clientDetailToHmisClientProfileType` and
 * `clientSearchItemToHmisClientProfileType` build from Clarity's payload. The
 * field names are kept as they were so the existing cards and forms read the
 * same object.
 */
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
