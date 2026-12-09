import {
  HmisDobQualityEnum,
  HmisGenderEnum,
  HmisNameQualityEnum,
  HmisRaceEnum,
  HmisSsnQualityEnum,
  HmisSuffixEnum,
  HmisVeteranStatusEnum,
  type THmisClientProfile,
} from '@monorepo/ba-platform/types';
import { hasClarityOwnedFields } from '../../hmisDirect/adapters';
import { toUpdateClientProfileInputHmis } from './toClientProfileInputsHmis';

const client = {
  id: '1',
  firstName: 'Ada',
  lastName: 'Lovelace',
  alias: 'Enchantress of Numbers',
  nameMiddle: 'B',
  nameQuality: HmisNameQualityEnum.Partial,
  nameSuffix: HmisSuffixEnum.Jr,
  birthDate: '1980-12-10',
  dobQuality: HmisDobQualityEnum.Full,
  gender: [HmisGenderEnum.WomanGirl],
  genderIdentityText: '',
  raceEthnicity: [HmisRaceEnum.Black],
  additionalRaceEthnicityDetail: '',
  veteran: HmisVeteranStatusEnum.No,
} as unknown as THmisClientProfile;

describe('toUpdateClientProfileInputHmis', () => {
  it('keeps the fields the section did not edit', () => {
    // A demographics edit sends only gender/race; Clarity's PUT clears what it
    // does not receive, so everything else has to come back from the client.
    const merged = toUpdateClientProfileInputHmis(client, {
      gender: [HmisGenderEnum.NonBinary],
    });

    expect(merged).not.toBeNull();
    expect(merged?.firstName).toBe('Ada');
    expect(merged?.lastName).toBe('Lovelace');
    expect(merged?.alias).toBe('Enchantress of Numbers');
    expect(merged?.nameQuality).toBe(HmisNameQualityEnum.Partial);
    expect(merged?.birthDate).toBe('1980-12-10');
    expect(merged?.dobQuality).toBe(HmisDobQualityEnum.Full);
    expect(merged?.gender).toEqual([HmisGenderEnum.NonBinary]);
    expect(merged?.raceEthnicity).toEqual([HmisRaceEnum.Black]);
  });

  it('preserves the raw SSN parts when another section is saved', () => {
    const merged = toUpdateClientProfileInputHmis(
      {
        ...client,
        ssn1: '123',
        ssn2: '45',
        ssn3: '6789',
        ssnQuality: HmisSsnQualityEnum.Full,
      },
      { firstName: 'Grace' },
    );

    expect(merged.ssn1).toBe('123');
    expect(merged.ssn2).toBe('45');
    expect(merged.ssn3).toBe('6789');
    expect(merged.ssnQuality).toBe(HmisSsnQualityEnum.Full);
  });

  it('lets the form override every field it does edit', () => {
    const merged = toUpdateClientProfileInputHmis(client, {
      firstName: 'Grace',
      nameQuality: HmisNameQualityEnum.Full,
    });

    expect(merged?.firstName).toBe('Grace');
    expect(merged?.nameQuality).toBe(HmisNameQualityEnum.Full);
  });

  it('falls back when the client has no value and the form has none either', () => {
    const bare = { id: '1' } as unknown as THmisClientProfile;

    const merged = toUpdateClientProfileInputHmis(bare, {});

    expect(merged?.nameQuality).toBe(HmisNameQualityEnum.Partial);
    expect(merged?.dobQuality).toBe(HmisDobQualityEnum.NotCollected);
    expect(merged?.gender).toEqual([HmisGenderEnum.NotCollected]);
    expect(merged?.raceEthnicity).toEqual([HmisRaceEnum.NotCollected]);
    expect(merged?.nameSuffix).toBe(HmisSuffixEnum.NoAnswer);
    expect(merged?.veteran).toBe(HmisVeteranStatusEnum.NotCollected);
    // Omitted, not blanked: '' would clear an answer Clarity never returned.
    expect(merged?.nameMiddle).toBeUndefined();
    expect(merged?.genderIdentityText).toBeUndefined();
    expect(merged?.additionalRaceEthnicityDetail).toBeUndefined();
  });

  it('sends an emptied screen answer so it clears in Clarity', () => {
    // Stored answers, not the fixture's empty strings, so a merge that kept
    // them would fail this assertion.
    const stored = {
      ...client,
      nameMiddle: 'B',
      genderIdentityText: 'Stored identity',
      additionalRaceEthnicityDetail: 'Stored detail',
    };

    const merged = toUpdateClientProfileInputHmis(stored, {
      nameMiddle: '',
      genderIdentityText: '',
      additionalRaceEthnicityDetail: '',
    });

    expect(merged.nameMiddle).toBe('');
    expect(merged.genderIdentityText).toBe('');
    expect(merged.additionalRaceEthnicityDetail).toBe('');
  });

  it('ignores an empty list in the form and keeps the client list', () => {
    const merged = toUpdateClientProfileInputHmis(client, { gender: [] });

    expect(merged?.gender).toEqual([HmisGenderEnum.WomanGirl]);
  });
});

describe('hasClarityOwnedFields', () => {
  it('is false for a section that edits only BetterAngels fields', () => {
    expect(hasClarityOwnedFields({ importantNotes: 'call before 5' })).toBe(
      false,
    );
  });

  it('is true when the section edits a Clarity column or screen answer', () => {
    expect(hasClarityOwnedFields({ gender: [HmisGenderEnum.WomanGirl] })).toBe(
      true,
    );
    expect(hasClarityOwnedFields({ firstName: 'Ada' })).toBe(true);
  });
});

describe('toUpdateClientProfileInputHmis veteran clearing', () => {
  it('clears veteran status when the form selects none', () => {
    const merged = toUpdateClientProfileInputHmis(client, { veteran: null });

    expect(merged.veteran).toBeNull();
  });
});

describe('toUpdateClientProfileInputHmis alias clearing', () => {
  it('clears an alias the section emptied instead of keeping the stored one', () => {
    const merged = toUpdateClientProfileInputHmis(client, { alias: null });

    expect(merged.alias).toBe('');
  });
});
