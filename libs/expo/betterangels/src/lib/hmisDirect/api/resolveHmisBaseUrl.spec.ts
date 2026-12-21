import { resolveHmisBaseUrl } from './resolveHmisBaseUrl';

describe('resolveHmisBaseUrl', () => {
  it('sends the production backend to LA Clarity', () => {
    // Literal on purpose: the whole point of the mapping is that the produc-
    // tion backend never reaches the sandbox, so comparing it against the
    // constant it returns would prove nothing.
    expect(resolveHmisBaseUrl('https://api.prod.betterangels.la')).toBe(
      'https://la.clarityhs.com',
    );
  });

  it('sends dev and local backends to the sandbox', () => {
    expect(resolveHmisBaseUrl('https://api.dev.betterangels.la')).toBe(
      'https://betterangels-sandbox.clarityhs.com',
    );
    expect(resolveHmisBaseUrl('http://localhost:8000')).toBe(
      'https://betterangels-sandbox.clarityhs.com',
    );
  });

  it('falls back to the sandbox for a host it does not know', () => {
    // Never guess production: an unknown host must not silently hit LA.
    expect(resolveHmisBaseUrl('https://some-new-env.betterangels.la')).toBe(
      'https://betterangels-sandbox.clarityhs.com',
    );
  });

  it('falls back to the sandbox for an unparseable url', () => {
    expect(resolveHmisBaseUrl('not a url')).toBe(
      'https://betterangels-sandbox.clarityhs.com',
    );
  });
});
