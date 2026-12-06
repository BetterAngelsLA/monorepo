import { renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLinkHmisSession } from './useLinkHmisSession';

const mocks = vi.hoisted(() => ({
  linkHmisSession: vi.fn(),
  refetchUser: vi.fn(),
  readCookies: vi.fn(),
  markMarker: vi.fn(),
}));

vi.mock('@monorepo/ba-platform', () => ({
  useApiConfig: () => ({ apiUrl: 'https://ba.test' }),
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.linkHmisSession],
}));

vi.mock('../../providers/user/UserProvider', () => ({
  useUser: () => ({ refetchUser: mocks.refetchUser }),
}));

vi.mock('../api/resolveHmisBaseUrl', () => ({
  resolveHmisBaseUrl: () => 'https://clarity.test',
}));

vi.mock('../api/readClarityCookieHeaderHmis', () => ({
  readClarityCookieHeaderHmis: mocks.readCookies,
}));

vi.mock('../api/hmisDeviceMarkerHmis', () => ({
  markHmisDeviceSessionHmis: mocks.markMarker,
}));

const renderLink = async () => {
  const { result } = await renderHook(() => useLinkHmisSession());
  return result;
};

describe('useLinkHmisSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readCookies.mockResolvedValue('cookie=1');
    mocks.refetchUser.mockResolvedValue(undefined);
    mocks.markMarker.mockResolvedValue(undefined);
  });

  it('marks the device before refreshing the user', async () => {
    mocks.linkHmisSession.mockResolvedValue({
      data: { hmisSessionLink: { __typename: 'HmisLoginSuccess' } },
      error: undefined,
    });

    const result = await renderLink();

    await expect(result.current()).resolves.toBeUndefined();
    expect(mocks.markMarker).toHaveBeenCalledTimes(1);
    expect(mocks.refetchUser).toHaveBeenCalledTimes(1);
    expect(mocks.markMarker.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.refetchUser.mock.invocationCallOrder[0],
    );
  });

  it('does not mark the device when the exchange is rejected', async () => {
    mocks.linkHmisSession.mockResolvedValue({
      data: { hmisSessionLink: { __typename: 'HmisLoginError' } },
      error: undefined,
    });

    const result = await renderLink();

    await expect(result.current()).rejects.toThrow('Sorry, login failed.');
    expect(mocks.markMarker).not.toHaveBeenCalled();
    expect(mocks.refetchUser).not.toHaveBeenCalled();
  });

  it('does not mark the device when the request fails', async () => {
    mocks.linkHmisSession.mockRejectedValue(new Error('network'));

    const result = await renderLink();

    await expect(result.current()).rejects.toThrow('Sorry, login failed.');
    expect(mocks.markMarker).not.toHaveBeenCalled();
    expect(mocks.refetchUser).not.toHaveBeenCalled();
  });
});
