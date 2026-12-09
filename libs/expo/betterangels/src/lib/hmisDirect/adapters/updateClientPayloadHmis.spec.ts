import {
  HmisDobQualityEnum,
  HmisGenderEnum,
  HmisNameQualityEnum,
  HmisRaceEnum,
  HmisSsnQualityEnum,
  HmisSuffixEnum,
  HmisVeteranStatusEnum,
  type THmisClientUpdateInput,
} from '@monorepo/ba-platform/types';
import { updateClientPayloadHmis } from './updateClientPayloadHmis';

const fullInput: THmisClientUpdateInput = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  birthDate: '1980-12-10T00:00:00',
  dobQuality: HmisDobQualityEnum.Full,
  nameQuality: HmisNameQualityEnum.Partial,
  gender: [HmisGenderEnum.WomanGirl, HmisGenderEnum.NonBinary],
  genderIdentityText: '',
  nameMiddle: 'B',
  nameSuffix: HmisSuffixEnum.Jr,
  raceEthnicity: [HmisRaceEnum.Black],
  additionalRaceEthnicityDetail: '',
  veteran: HmisVeteranStatusEnum.No,
};

describe('updateClientPayloadHmis', () => {
  it('splits columns from screen answers', () => {
    const payload = updateClientPayloadHmis(fullInput);

    expect(payload.client).toEqual({
      first_name: 'Ada',
      last_name: 'Lovelace',
      birth_date: '1980-12-10',
      dob_quality: 1,
      name_quality: 2,
    });
    expect(payload.screenValues).toEqual({
      gender: [0, 4],
      gender_identity_text: '',
      name_middle: 'B',
      name_suffix: 1,
      race_ethnicity: [3],
      additional_race_ethnicity_detail: '',
      veteran: 0,
    });
  });

  it('sends the SSN columns and quality back unchanged', () => {
    const payload = updateClientPayloadHmis({
      ...fullInput,
      ssn1: '123',
      ssn2: '45',
      ssn3: '6789',
      ssnQuality: HmisSsnQualityEnum.Full,
    });

    expect(payload.client).toMatchObject({
      ssn1: '123',
      ssn2: '45',
      ssn3: '6789',
      ssn_quality: 1,
    });
  });

  it('sends the alias and an explicitly cleared date', () => {
    const payload = updateClientPayloadHmis({
      ...fullInput,
      alias: 'Enchantress',
      birthDate: null,
    });

    expect(payload.screenValues.alias).toBe('Enchantress');
    expect(payload.client.birth_date).toBeNull();
  });

  it('does not ask Clarity to return the profile on a write', () => {
    const payload = updateClientPayloadHmis(fullInput);

    expect(payload).not.toHaveProperty('fields');
  });

  it('never sends a field Clarity does not own', () => {
    const payload = updateClientPayloadHmis({
      ...fullInput,
      // BetterAngels-only fields the section forms also carry.
      importantNotes: 'do not send me',
      email: 'ada@example.com',
    } as THmisClientUpdateInput);

    expect(payload.client).not.toHaveProperty('important_notes');
    expect(payload.client).not.toHaveProperty('email');
    expect(payload.screenValues).not.toHaveProperty('email');
  });

  it('omits an unparseable date of birth instead of sending it', () => {
    const payload = updateClientPayloadHmis({
      ...fullInput,
      birthDate: 'not a date',
    });

    expect(payload.client).not.toHaveProperty('birth_date');
  });
});
