import { getClientPhotoUrisHmis } from './clientPhotoUrisHmis';

describe('getClientPhotoUrisHmis', () => {
  it('builds the authenticated Clarity photo URLs', () => {
    expect(getClientPhotoUrisHmis('https://clarity.test', 42, 3)).toEqual({
      contentUri: 'https://clarity.test/api1/clients/42/photo?t=3',
      thumbnailUri: 'https://clarity.test/api1/clients/42/photo/thumb?t=3',
    });
  });

  it('uses our placeholder when Clarity has no photo', () => {
    expect(
      getClientPhotoUrisHmis('https://clarity.test', 42, 0, false),
    ).toEqual({
      contentUri: null,
      thumbnailUri: null,
    });
  });

  it('returns no URLs without a client or base URL', () => {
    expect(getClientPhotoUrisHmis(null, 42, 0)).toEqual({
      contentUri: null,
      thumbnailUri: null,
    });
    expect(getClientPhotoUrisHmis('https://clarity.test', null, 0)).toEqual({
      contentUri: null,
      thumbnailUri: null,
    });
  });
});
