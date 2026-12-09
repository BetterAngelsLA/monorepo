import { clientDetailToHmisClientProfile } from './clientDetailToHmisClientProfile';

describe('clientDetailToHmisClientProfile', () => {
  it('maps a Clarity detail payload to the HMIS profile shape', () => {
    const client = clientDetailToHmisClientProfile({
      id: 468,
      unique_identifier: '69E44770D',
      alias: null,
      first_name: 'John',
      last_name: 'Smith',
      birth_date: '2001-01-01',
      dob_quality: 1,
      name_quality: 1,
      ssn_quality: 1,
      personal_id: 'P-42',
      screenValues: {
        age: 24,
        gender: [0, 3],
        gender_identity_text: 'Gen Id',
        name_middle: 'B',
        name_suffix: 1,
        race_ethnicity: [1, 2],
        additional_race_ethnicity_detail: 'AddlRace',
        veteran: 1,
      },
    });

    expect(client).toMatchObject({
      id: '468',
      hmisId: '468',
      uniqueIdentifier: '69E44770D',
      firstName: 'John',
      lastName: 'Smith',
      birthDate: '2001-01-01',
      // Clarity ordinals are converted to the names the display maps key on.
      nameQuality: 'FULL',
      dobQuality: 'FULL',
      nameMiddle: 'B',
      nameSuffix: 'JR',
      age: 24,
      gender: ['WOMAN_GIRL', 'DIFFERENT'],
      genderIdentityText: 'Gen Id',
      raceEthnicity: ['INDIGENOUS', 'ASIAN'],
      additionalRaceEthnicityDetail: 'AddlRace',
      veteran: 'YES',
      ssn: '***-**-****',
      ssnQuality: 'FULL',
      personalId: 'P-42',
    });
  });
  it('masks for full or partial SSN quality, not for not-collected', () => {
    const full = clientDetailToHmisClientProfile({ id: 1, ssn_quality: 1 });
    const partial = clientDetailToHmisClientProfile({ id: 2, ssn_quality: 2 });
    const none = clientDetailToHmisClientProfile({ id: 3, ssn_quality: 99 });

    expect(full.ssn).toBe('***-**-****');
    expect(partial.ssn).toBe('***-**-****');
    expect(none.ssn).toBeNull();
    expect(none.ssnQuality).toBe('NOT_COLLECTED');
  });

  it('falls back to top-level values when a sub-field is not nested', () => {
    const client = clientDetailToHmisClientProfile({
      id: '42',
      gender: [9],
      name_suffix: 2,
    });

    expect(client.gender).toEqual(['NO_ANSWER']);
    expect(client.nameSuffix).toBe('SR');
  });

  it('returns null for unset or unknown values', () => {
    const client = clientDetailToHmisClientProfile({
      id: 1,
      veteran: 55,
    });

    expect(client.firstName).toBeNull();
    expect(client.nameQuality).toBeNull();
    expect(client.nameSuffix).toBeNull();
    expect(client.age).toBeNull();
    expect(client.gender).toBeNull();
    expect(client.veteran).toBeNull();
    expect(client.ssn).toBeNull();
    expect(client.ssnQuality).toBeNull();
    expect(client.personalId).toBeNull();
  });
});
