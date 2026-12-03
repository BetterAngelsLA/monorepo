import { HmisNameQualityEnum, HmisSuffixEnum } from '@monorepo/ba-platform/types';
import { createClientPayloadHmisDirect } from './createClientPayloadHmisDirect';

describe('createClientPayloadHmisDirect', () => {
  it('sends name quality as the ordinal Clarity accepts, not the enum name', () => {
    const payload = createClientPayloadHmisDirect({
      firstName: 'Smoke',
      lastName: 'Testclient',
      nameQuality: HmisNameQualityEnum.Full,
    });

    expect(payload.client.name_quality).toBe(1);
  });

  it('maps every name quality ordinal', () => {
    const ordinalFor = (nameQuality: HmisNameQualityEnum) =>
      createClientPayloadHmisDirect({
        firstName: 'A',
        lastName: 'B',
        nameQuality,
      }).client.name_quality;

    expect(ordinalFor(HmisNameQualityEnum.Full)).toBe(1);
    expect(ordinalFor(HmisNameQualityEnum.Partial)).toBe(2);
    expect(ordinalFor(HmisNameQualityEnum.DontKnow)).toBe(8);
    expect(ordinalFor(HmisNameQualityEnum.NoAnswer)).toBe(9);
    expect(ordinalFor(HmisNameQualityEnum.NotCollected)).toBe(99);
  });

  it('maps the suffix ordinal', () => {
    const payload = createClientPayloadHmisDirect({
      firstName: 'A',
      lastName: 'B',
      nameSuffix: HmisSuffixEnum.Jr,
    });

    expect(payload.screenValues.name_suffix).toBe(1);
  });

  it('falls back to valid ordinals when the form leaves them empty', () => {
    const payload = createClientPayloadHmisDirect({
      firstName: 'A',
      lastName: 'B',
    });

    // 2 = partial name reported, 9 = prefers not to answer.
    expect(payload.client.name_quality).toBe(2);
    expect(payload.screenValues.name_suffix).toBe(9);
    expect(payload.client.dob_quality).toBe(99);
    expect(payload.client.ssn_quality).toBe(99);
  });

  it('never sends an enum name anywhere in the body', () => {
    const payload = createClientPayloadHmisDirect({
      firstName: 'A',
      lastName: 'B',
      nameQuality: HmisNameQualityEnum.Full,
      nameSuffix: HmisSuffixEnum.NoAnswer,
    });
    const serialized = JSON.stringify(payload);

    expect(serialized).not.toContain(HmisNameQualityEnum.Full);
    expect(serialized).not.toContain(HmisSuffixEnum.NoAnswer);
  });
});
