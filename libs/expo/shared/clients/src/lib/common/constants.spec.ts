import { MODERN_BROWSER_USER_AGENT } from './constants';

/**
 * Clarity only serves the app when it reads the User-Agent as a browser.
 *
 * A malformed value fails quietly — the login POST still answers `302`, the
 * session it establishes is not authenticated, and the next `/api1` call
 * answers `401` — so a bad edit shows up as a mysterious sign-out rather than
 * as a rejected request. Verified against the sandbox: Chrome 90 (2021) is
 * accepted, while `Mozilla/5.0`, an iOS `CFNetwork` agent and no agent at all
 * are rejected.
 *
 * These assertions pin the shape, not the version. Nothing here needs bumping
 * over time; each one encodes a way the value has been observed to break.
 */
describe('MODERN_BROWSER_USER_AGENT', () => {
  it('is shaped like the browser agent Clarity accepts', () => {
    expect(MODERN_BROWSER_USER_AGENT).toMatch(/^Mozilla\/5\.0 \(/);
    expect(MODERN_BROWSER_USER_AGENT).toContain('AppleWebKit/537.36');
    expect(MODERN_BROWSER_USER_AGENT).toContain('(KHTML, like Gecko)');
    expect(MODERN_BROWSER_USER_AGENT).toMatch(/Chrome\/\d+\./);
    expect(MODERN_BROWSER_USER_AGENT).toContain('Safari/537.36');
  });

  it('is not a bare or a native agent', () => {
    // The three values the sandbox rejects.
    expect(MODERN_BROWSER_USER_AGENT.trim()).not.toBe('Mozilla/5.0');
    expect(MODERN_BROWSER_USER_AGENT).not.toMatch(
      /CFNetwork|Darwin|okhttp|ReactNative/i,
    );
    expect(MODERN_BROWSER_USER_AGENT.length).toBeGreaterThan(0);
  });
});
