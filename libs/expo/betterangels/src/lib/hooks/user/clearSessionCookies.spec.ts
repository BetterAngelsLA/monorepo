import CookieManager from '@preeternal/react-native-cookie-manager';

import { clearSessionCookies } from './clearSessionCookies';

vi.mock('@preeternal/react-native-cookie-manager', () => ({
  __esModule: true,
  default: {
    clearAllStores: vi.fn(() => Promise.resolve(true)),
    getAllAsArray: vi.fn(),
    set: vi.fn(() => Promise.resolve(true)),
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
    expect(vi.mocked(CookieManager.set)).not.toHaveBeenCalled();
  });

  it('wipes both stores, then puts the identity provider cookies back', async () => {
    // The identity provider's cookies live in the WebKit store.
    vi.mocked(CookieManager.getAllAsArray).mockImplementation((useWebKit) =>
      Promise.resolve(
        useWebKit
          ? [
              cookie('did'),
              cookie('did_compat'),
              cookie('auth0_session_0'),
              cookie('did_leading_dot', '.auth.clarityhs.com'),
              cookie('clarity_session', 'betterangels-sandbox.clarityhs.com'),
              cookie('sessionid', 'localhost'),
            ]
          : [],
      ),
    );

    await clearSessionCookies({ keepDeviceTrust: true });

    // The wipe is unconditional — `clearByName` did not reach the WebKit store,
    // which let a live Clarity session survive the teardown.
    expect(vi.mocked(CookieManager.clearAllStores)).toHaveBeenCalledTimes(1);

    const restored = vi
      .mocked(CookieManager.set)
      .mock.calls.map(
        ([url, restored]) => `${restored.name}@${url}@${restored.domain ?? ''}`,
      );

    // Everything on the identity provider's host survives; the Clarity session
    // and the app's own cookies do not.
    expect(restored).toEqual([
      'did@https://auth.clarityhs.com@auth.clarityhs.com',
      'did_compat@https://auth.clarityhs.com@auth.clarityhs.com',
      'auth0_session_0@https://auth.clarityhs.com@auth.clarityhs.com',
      'did_leading_dot@https://auth.clarityhs.com@auth.clarityhs.com',
    ]);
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
      new Error('store unavailable'),
    );

    await expect(clearSessionCookies()).resolves.toBeUndefined();
  });
});
