import CookieManager from '@preeternal/react-native-cookie-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useSignOut from './useSignOut';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(() => Promise.resolve()),
  clearStore: vi.fn(() => Promise.resolve()),
  clearQueries: vi.fn(),
  clearActiveOrgId: vi.fn(),
  cancelAllUploadRunners: vi.fn(),
  clearReferralDraft: vi.fn(),
  setUser: vi.fn(),
}));

vi.mock('@apollo/client', () => ({
  gql: (strings: TemplateStringsArray) => strings.join(''),
}));

vi.mock('@apollo/client/react', () => ({
  useApolloClient: () => ({ clearStore: mocks.clearStore }),
  useMutation: () => [mocks.logout, { loading: false, error: undefined }],
}));

vi.mock('@monorepo/ba-platform', () => ({
  clearActiveOrgId: mocks.clearActiveOrgId,
}));

// The clients barrel pulls in expo-modules-core, which vitest-native cannot
// strip; provide only the surface `useSignOut` uses.
vi.mock('@monorepo/expo/shared/clients', () => ({
  HMIS_API_URL_STORAGE_KEY: 'hmis_api_url',
  HMIS_AUTH_DOMAIN_STORAGE_KEY: 'hmis_auth_domain',
}));

vi.mock('@preeternal/react-native-cookie-manager', () => ({
  __esModule: true,
  default: {
    clearAll: vi.fn(() => Promise.resolve()),
    clearAllStores: vi.fn(() => Promise.resolve()),
    getAllAsArray: vi.fn(() => Promise.resolve([])),
    set: vi.fn(() => Promise.resolve()),
  },
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ clear: mocks.clearQueries }),
}));

vi.mock('../../providers/uploadProgress/uploadRunnerRegistry', () => ({
  cancelAllUploadRunners: mocks.cancelAllUploadRunners,
}));

vi.mock('../../providers/user/UserProvider', () => ({
  useUser: () => ({ setUser: mocks.setUser }),
}));

// The draft is a separate on-device record that `useClearLocalSession` does not
// touch, so `useSignOut` clears it itself.
vi.mock('../../draft/referralDraftStorage', () => ({
  endReferralDraftSession: mocks.clearReferralDraft,
}));

describe('useSignOut', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears HMIS pointers, caches and user on success', async () => {
    const { result } = await renderHook(() => useSignOut());

    await act(async () => {
      await result.current.signOut();
    });

    expect(mocks.logout).toHaveBeenCalledTimes(1);
    // Both stores: the native jar and the WKWebView jar the HMIS sign-in uses.
    expect(vi.mocked(CookieManager.clearAllStores)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(AsyncStorage.removeItem)).toHaveBeenCalledWith(
      'hmis_api_url',
    );
    expect(vi.mocked(AsyncStorage.removeItem)).toHaveBeenCalledWith(
      'hmis_auth_domain',
    );
    expect(mocks.clearStore).toHaveBeenCalledTimes(1);
    expect(mocks.clearQueries).toHaveBeenCalledTimes(1);
    expect(mocks.clearActiveOrgId).toHaveBeenCalledTimes(1);
    expect(mocks.setUser).toHaveBeenCalledWith(undefined);
    expect(mocks.clearReferralDraft).toHaveBeenCalledTimes(1);
  });

  it('keeps the Auth0 device-trust cookie on explicit sign-out', async () => {
    const cookies = [
      {
        name: 'did',
        value: 'device-credential',
        domain: '.auth.clarityhs.com',
      },
      {
        name: 'auth0_session_0',
        value: 'sso-session',
        domain: '.auth.clarityhs.com',
      },
    ];
    vi.mocked(CookieManager.getAllAsArray).mockImplementation((useWebKit) =>
      Promise.resolve(useWebKit ? cookies : []),
    );

    const { result } = await renderHook(() => useSignOut());

    await act(async () => {
      await result.current.signOut();
    });

    expect(vi.mocked(CookieManager.set)).toHaveBeenCalledWith(
      'https://auth.clarityhs.com',
      expect.objectContaining({
        name: 'did',
        value: 'device-credential',
        domain: 'auth.clarityhs.com',
      }),
      true,
    );
    expect(vi.mocked(CookieManager.set)).not.toHaveBeenCalledWith(
      'https://auth.clarityhs.com',
      expect.objectContaining({ name: 'auth0_session_0' }),
      true,
    );
  });

  it('still signs the user out locally when HMIS storage removal fails', async () => {
    vi.mocked(AsyncStorage.removeItem).mockRejectedValueOnce(
      new Error('storage unavailable'),
    );

    const { result } = await renderHook(() => useSignOut());

    await act(async () => {
      await result.current.signOut();
    });

    // The failure must not abort the remaining cleanup steps...
    expect(mocks.clearStore).toHaveBeenCalledTimes(1);
    expect(mocks.clearQueries).toHaveBeenCalledTimes(1);
    expect(mocks.clearActiveOrgId).toHaveBeenCalledTimes(1);
    // ...and above all, the user must still end up signed out locally.
    expect(mocks.setUser).toHaveBeenCalledWith(undefined);
  });

  it('still signs the user out locally when clearing cookies fails', async () => {
    vi.mocked(CookieManager.clearAllStores).mockRejectedValueOnce(
      new Error('cookie store unavailable'),
    );

    const { result } = await renderHook(() => useSignOut());

    await act(async () => {
      await result.current.signOut();
    });

    // The claim in the name is that the *whole* local sign-out still happens,
    // so every step has to be asserted, not just the first two.
    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(mocks.clearStore).toHaveBeenCalledTimes(1);
    expect(mocks.clearQueries).toHaveBeenCalledTimes(1);
    expect(mocks.clearActiveOrgId).toHaveBeenCalledTimes(1);
    expect(mocks.clearReferralDraft).toHaveBeenCalledTimes(1);
    expect(mocks.setUser).toHaveBeenCalledWith(undefined);
    // The draft wipe runs before any await that can reject, so a failed native
    // cleanup cannot skip it.
    expect(mocks.clearReferralDraft).toHaveBeenCalledTimes(1);
  });
});
