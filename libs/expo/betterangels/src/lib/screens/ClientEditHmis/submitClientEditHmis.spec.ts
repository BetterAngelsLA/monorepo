import {
  HmisDobQualityEnum,
  HmisGenderEnum,
  HmisNameQualityEnum,
  HmisRaceEnum,
  HmisSuffixEnum,
  HmisVeteranStatusEnum,
  type HmisClientProfileType,
  type THmisClientUpdateInput,
} from '@monorepo/ba-platform/types';
import { submitClientEditHmis } from './submitClientEditHmis';

const client = {
  __typename: 'HmisClientProfileType',
  id: '1',
  firstName: 'Ada',
  lastName: 'Lovelace',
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
} as unknown as HmisClientProfileType;

describe('submitClientEditHmis', () => {
  it('does not send a request for a section Clarity cannot store', async () => {
    const update = vi.fn();

    const result = await submitClientEditHmis({
      client,
      formValues: { importantNotes: 'call before 5' } as Partial<THmisClientUpdateInput>,
      update,
    });

    expect(result).toEqual({ status: 'unsupported' });
    expect(update).not.toHaveBeenCalled();
  });

  it('sends the client with the section edit overlaid', async () => {
    const update = vi.fn().mockResolvedValue(undefined);

    const result = await submitClientEditHmis({
      client,
      formValues: { gender: [HmisGenderEnum.NonBinary] },
      update,
    });

    expect(result).toEqual({ status: 'saved' });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0]).toMatchObject({
      firstName: 'Ada',
      lastName: 'Lovelace',
      nameQuality: HmisNameQualityEnum.Partial,
      gender: [HmisGenderEnum.NonBinary],
    });
  });

  it('sends an alias edit, which only the Full Name section changes', async () => {
    const update = vi.fn().mockResolvedValue(undefined);

    await submitClientEditHmis({
      client,
      formValues: { alias: 'Enchantress of Numbers' },
      update,
    });

    expect(update.mock.calls[0][0]).toMatchObject({
      alias: 'Enchantress of Numbers',
    });
  });

  it('sends a cleared date as null instead of the old value', async () => {
    const update = vi.fn().mockResolvedValue(undefined);

    await submitClientEditHmis({
      client,
      formValues: { birthDate: null },
      update,
    });

    expect(update.mock.calls[0][0]).toMatchObject({ birthDate: null });
  });

  it('reports a failed save without throwing', async () => {
    const error = new Error('Clarity said no');
    const update = vi.fn().mockRejectedValue(error);

    const result = await submitClientEditHmis({
      client,
      formValues: { firstName: 'Grace' },
      update,
    });

    expect(result).toEqual({ status: 'failed', error });
  });
});
