import { clientDetailRouteHmis } from './clientDetailRouteHmis';

describe('clientDetailRouteHmis', () => {
  it('opens the Clarity-backed client screen', () => {
    // `/client/{id}` reads through the backend bridge, which has no HMIS
    // credentials after a device login.
    expect(clientDetailRouteHmis('480')).toBe('/hmis-direct-client/480');
  });

  it('encodes an opaque id', () => {
    expect(clientDetailRouteHmis('A/B 1')).toBe(
      '/hmis-direct-client/A%2FB%201'
    );
  });
});
