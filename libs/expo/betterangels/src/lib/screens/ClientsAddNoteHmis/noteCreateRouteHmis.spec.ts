import { noteCreateRouteHmis } from './noteCreateRouteHmis';

const paramsOf = (route: string | null): URLSearchParams =>
  new URLSearchParams(route?.split('?')[1] ?? '');

describe('noteCreateRouteHmis', () => {
  it('encodes the Clarity id', () => {
    // Opaque ids can contain slashes and spaces.
    const route = noteCreateRouteHmis('7', 'A/B 1');

    expect(route).toMatch(/^\/notes-hmis\/create\?/);
    expect(paramsOf(route).get('clientHmisId')).toBe('A/B 1');
    expect(route).not.toContain('clientHmisId=A/B 1');
  });

  it('carries the unique identifier when given', () => {
    expect(
      paramsOf(noteCreateRouteHmis('7', '479', '171F11063')).get(
        'clientUniqueIdentifier'
      )
    ).toBe('171F11063');
  });

  it('omits it when absent', () => {
    expect(
      paramsOf(noteCreateRouteHmis('7', '479')).has('clientUniqueIdentifier')
    ).toBe(false);
  });

  it('returns nothing without a Clarity id', () => {
    expect(noteCreateRouteHmis('7', null)).toBeNull();
    expect(noteCreateRouteHmis('7', undefined)).toBeNull();
    expect(noteCreateRouteHmis('7', '')).toBeNull();
  });
});
