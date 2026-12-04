import { readNoteCreateParamsHmis } from './noteCreateParamsHmis';

describe('readNoteCreateParamsHmis', () => {
  it('returns both ids and the origin', () => {
    expect(
      readNoteCreateParamsHmis({
        clientId: '1',
        clientHmisId: '479',
        arrivedFrom: '/',
      })
    ).toEqual({ clientId: '1', clientHmisId: '479', arrivedFrom: '/' });
  });

  it('refuses without a Clarity id', () => {
    // The note cannot be written to Clarity at all.
    expect(() => readNoteCreateParamsHmis({ clientId: '1' })).toThrow(
      'Something went wrong. Please try again.'
    );
  });

  it('refuses without a local id', () => {
    // The note mutation links on the local row.
    expect(() => readNoteCreateParamsHmis({ clientHmisId: '479' })).toThrow(
      'Something went wrong. Please try again.'
    );
  });
});
