import { isSignedInUrlHmis } from './isSignedInUrlHmis';

describe('isSignedInUrlHmis', () => {
  it('treats the Clarity app and its routes as signed in', () => {
    expect(isSignedInUrlHmis('https://hmis.example.com/horizon')).toBe(true);
    expect(isSignedInUrlHmis('https://hmis.example.com/horizon/clients')).toBe(
      true
    );
    expect(isSignedInUrlHmis('https://hmis.example.com/horizon/')).toBe(true);
  });

  it('ignores a /horizon that only appears in a query string', () => {
    expect(
      isSignedInUrlHmis('https://hmis.example.com/login?next=/horizon')
    ).toBe(false);
    expect(
      isSignedInUrlHmis('https://hmis.example.com/login?redirect=%2Fhorizon')
    ).toBe(false);
  });

  it('ignores pages that merely start with the same characters', () => {
    expect(isSignedInUrlHmis('https://hmis.example.com/horizonx')).toBe(false);
    expect(isSignedInUrlHmis('https://hmis.example.com/login')).toBe(false);
  });

  it('is not fooled by the host', () => {
    expect(isSignedInUrlHmis('https://horizon.example.com/login')).toBe(false);
  });

  it('returns false for something that is not a URL', () => {
    expect(isSignedInUrlHmis('')).toBe(false);
    expect(isSignedInUrlHmis('about:blank')).toBe(false);
  });
});
