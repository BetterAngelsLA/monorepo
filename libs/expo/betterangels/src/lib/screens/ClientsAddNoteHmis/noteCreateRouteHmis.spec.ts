import { noteCreateRouteHmis } from './noteCreateRouteHmis';

describe('noteCreateRouteHmis', () => {
  it('encodes the Clarity id', () => {
    expect(noteCreateRouteHmis('7', 'A/B 1')).toBe(
      '/notes-hmis/create?clientId=7&clientHmisId=A%2FB%201'
    );
  });

  it('returns nothing without a Clarity id', () => {
    expect(noteCreateRouteHmis('7', null)).toBeNull();
    expect(noteCreateRouteHmis('7', undefined)).toBeNull();
    expect(noteCreateRouteHmis('7', '')).toBeNull();
  });
});
