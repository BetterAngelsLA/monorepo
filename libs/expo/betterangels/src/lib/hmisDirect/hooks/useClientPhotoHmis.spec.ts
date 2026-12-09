import { getClientPhotoUrisHmis } from './clientPhotoUrisHmis';

describe('getClientPhotoUrisHmis', () => {
  it('builds the authenticated Clarity photo URLs', () => {
    expect(getClientPhotoUrisHmis('https://clarity.test', 42, 3)).toEqual({
      contentUri: 'https://clarity.test/api1/clients/42/photo?t=3',
      thumbnailUri: 'https://clarity.test/api1/clients/42/photo/thumb?t=3',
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
