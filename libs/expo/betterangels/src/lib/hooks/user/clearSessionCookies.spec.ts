import CookieManager from '@preeternal/react-native-cookie-manager';

import { clearSessionCookies } from './clearSessionCookies';

vi.mock('@preeternal/react-native-cookie-manager', () => ({
  __esModule: true,
  default: {
    clearAllStores: vi.fn(() => Promise.resolve(true)),
    getAllAsArray: vi.fn(),
    clearByName: vi.fn(() => Promise.resolve(true)),
  },
}));

const cookie = (name: string, domain = 'auth.clarityhs.com') => ({
  name,
  value: 'v',
  domain,
});

describe('clearSessionCookies', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears both stores by default', async () => {
    await clearSessionCookies();

    expect(vi.mocked(CookieManager.clearAllStores)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(CookieManager.clearByName)).not.toHaveBeenCalled();
  });

  it('keeps the device-trust cookies but drops every session cookie', async () => {
    // The Clarity cookies live in the WebKit store; the native one is empty.
    vi.mocked(CookieManager.getAllAsArray).mockImplementation((useWebKit) =>
      Promise.resolve(
        useWebKit
          ? [
              cookie('did'),
              cookie('did_compat'),
              cookie('auth0_session_0'),
              cookie('clarity_session', 'betterangels-sandbox.clarityhs.com'),
            ]
          : []
      )
    );

    await clearSessionCookies({ keepDeviceTrust: true });

    expect(vi.mocked(CookieManager.clearAllStores)).not.toHaveBeenCalled();

    const cleared = vi
      .mocked(CookieManager.clearByName)
      .mock.calls.map(([, name]) => name);

    expect(cleared).toEqual(['auth0_session_0', 'clarity_session']);
    expect(cleared).not.toContain('did');
    expect(cleared).not.toContain('did_compat');
  });

  it('clears both the native and the WebKit store when keeping device trust', async () => {
    vi.mocked(CookieManager.getAllAsArray).mockResolvedValue([]);

    await clearSessionCookies({ keepDeviceTrust: true });

    const stores = vi
      .mocked(CookieManager.getAllAsArray)
      .mock.calls.map(([useWebKit]) => useWebKit);

    expect(stores).toEqual([false, true]);
  });

  it('never throws: the session is already gone when this runs', async () => {
    vi.mocked(CookieManager.clearAllStores).mockRejectedValueOnce(
      new Error('store unavailable')
    );

    await expect(clearSessionCookies()).resolves.toBeUndefined();
  });
});
