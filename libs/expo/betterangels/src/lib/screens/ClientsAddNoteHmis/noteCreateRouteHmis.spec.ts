import { noteCreateRouteHmis } from './noteCreateRouteHmis';

describe('noteCreateRouteHmis', () => {
  it('encodes the Clarity id', () => {
<<<<<<< HEAD
    // Opaque ids can contain slashes and spaces.
    const route = noteCreateRouteHmis('A/B 1');

    expect(route).toBe('/notes-hmis/create?clientHmisId=A%2FB%201');
  });

  it('carries no other identifier', () => {
    // The local row is resolvable from the Clarity id, so a second id in the
    // URL is a second source of truth that can drift.
    const params = new URLSearchParams(
      noteCreateRouteHmis('479')?.split('?')[1] ?? ''
    );

    expect([...params.keys()]).toEqual(['clientHmisId']);
  });

  it('returns nothing without a Clarity id', () => {
    expect(noteCreateRouteHmis(null)).toBeNull();
    expect(noteCreateRouteHmis(undefined)).toBeNull();
    expect(noteCreateRouteHmis('')).toBeNull();
=======
    expect(noteCreateRouteHmis('7', 'A/B 1')).toBe(
      '/notes-hmis/create?clientId=7&clientHmisId=A%2FB%201'
    );
  });

  it('returns nothing without a Clarity id', () => {
    expect(noteCreateRouteHmis('7', null)).toBeNull();
    expect(noteCreateRouteHmis('7', undefined)).toBeNull();
    expect(noteCreateRouteHmis('7', '')).toBeNull();
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
  });
});
