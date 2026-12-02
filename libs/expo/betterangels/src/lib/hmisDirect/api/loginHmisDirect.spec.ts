import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorHmisDirect } from './errors';
import { loginHmisDirect } from './loginHmisDirect';

const mocks = vi.hoisted(() => {
  class MockErrorHmis extends Error {
    status: number;
    data?: unknown;

    constructor(message: string, status: number, data?: unknown) {
      super(message);
      this.name = 'ErrorHmis';
      this.status = status;
      this.data = data;
    }
  }

  return { ErrorHmis: MockErrorHmis };
});

// The clients barrel pulls in expo-modules-core, which vitest-native cannot
// strip; provide only the surface these modules use.
vi.mock('@monorepo/expo/shared/clients', () => ({
  ErrorHmis: mocks.ErrorHmis,
  MODERN_BROWSER_USER_AGENT: 'Mozilla/5.0 (test)',
}));

const BASE_URL = 'https://betterangels-sandbox.clarityhs.com';

const LOGIN_HTML = `
  <html><head>
    <meta name="csrf-param" content="_csrf">
    <meta name="csrf-token" content="token-123">
  </head></html>`;

const responseWith = (status: number, body = '') => ({
  ok: status >= 200 && status < 300,
  status,
  text: () => Promise.resolve(body),
});

const fetchMock = vi.fn();

describe('loginHmisDirect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('reads the CSRF pair, posts the form and returns the Clarity user id', async () => {
    fetchMock
      .mockResolvedValueOnce(responseWith(200, LOGIN_HTML))
      .mockResolvedValueOnce(responseWith(200, '<html>horizon</html>'))
      .mockResolvedValueOnce(responseWith(200, '{"id":32}'));

    await expect(
      loginHmisDirect({
        baseUrl: BASE_URL,
        email: 'paul@betterangels.la',
        password: 'p@ss word',
      }),
    ).resolves.toEqual({ hmisUserId: 32 });

    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [pageUrl, pageInit] = fetchMock.mock.calls[0];
    expect(pageUrl).toBe(`${BASE_URL}/login`);
    expect((pageInit as RequestInit).method).toBe('GET');

    const [postUrl, postInit] = fetchMock.mock.calls[1];
    expect(postUrl).toBe(`${BASE_URL}/login`);
    expect((postInit as RequestInit).method).toBe('POST');
    expect(new Headers((postInit as RequestInit).headers).get('Content-Type')).toBe(
      'application/x-www-form-urlencoded',
    );

    const body = String((postInit as RequestInit).body);
    expect(body).toContain('_csrf=token-123');
    expect(body).toContain(
      `LoginForm%5Busername%5D=${encodeURIComponent('paul@betterangels.la')}`,
    );
    expect(body).toContain(
      `LoginForm%5Bpassword%5D=${encodeURIComponent('p@ss word')}`,
    );
    expect(body).toContain('LoginForm%5Bexternal_idp_id%5D=');
    expect(body).toContain('LoginForm%5BfingerPrint%5D=');

    const [meUrl] = fetchMock.mock.calls[2];
    expect(meUrl).toBe(`${BASE_URL}/api1/current-user?fields=id`);
  });

  it('fails without posting when the login page has no CSRF token', async () => {
    fetchMock.mockResolvedValueOnce(responseWith(200, '<html>changed</html>'));

    const error = await loginHmisDirect({
      baseUrl: BASE_URL,
      email: 'a@b.co',
      password: 'x',
    }).catch((err) => err);

    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(error.message).toMatch(/CSRF token/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects with 401 when Clarity refuses the credentials', async () => {
    fetchMock
      .mockResolvedValueOnce(responseWith(200, LOGIN_HTML))
      // Clarity re-renders the login page with 200 on a bad password
      .mockResolvedValueOnce(responseWith(200, '<html>login again</html>'))
      .mockResolvedValueOnce(responseWith(401, '{"status":401}'));

    const error = await loginHmisDirect({
      baseUrl: BASE_URL,
      email: 'a@b.co',
      password: 'wrong',
    }).catch((err) => err);

    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(error.status).toBe(401);
    expect(error.message).toMatch(/Invalid HMIS email or password/i);
  });

  it('surfaces a login page error status', async () => {
    fetchMock.mockResolvedValueOnce(responseWith(503, 'unavailable'));

    const error = await loginHmisDirect({
      baseUrl: BASE_URL,
      email: 'a@b.co',
      password: 'x',
    }).catch((err) => err);

    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(error.status).toBe(503);
  });
});
