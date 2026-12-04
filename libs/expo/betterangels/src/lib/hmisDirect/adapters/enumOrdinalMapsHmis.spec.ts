import {
  nameQualityEnumNameToOrdinalHmisDirect,
  suffixEnumNameToOrdinalHmisDirect,
} from './enumOrdinalMapsHmis';

describe('enum name to ordinal maps', () => {
  it('writes the HUD code for a name quality', () => {
    expect(nameQualityEnumNameToOrdinalHmisDirect.PARTIAL).toBe(2);
    expect(nameQualityEnumNameToOrdinalHmisDirect.FULL).toBe(1);
    expect(nameQualityEnumNameToOrdinalHmisDirect.NOT_COLLECTED).toBe(99);
  });

  it('writes the HUD code for a suffix', () => {
    expect(suffixEnumNameToOrdinalHmisDirect.JR).toBe(1);
    expect(suffixEnumNameToOrdinalHmisDirect.NO_ANSWER).toBe(9);
  });

  it('round-trips every mapped value', async () => {
    const { nameQualityOrdinalToEnumNameHmisDirect } = await import(
      './enumOrdinalMapsHmis'
    );

    for (const [ordinal, name] of Object.entries(
      nameQualityOrdinalToEnumNameHmisDirect
    )) {
      expect(nameQualityEnumNameToOrdinalHmisDirect[name!]).toBe(
        Number(ordinal)
      );
    }
  });
});
