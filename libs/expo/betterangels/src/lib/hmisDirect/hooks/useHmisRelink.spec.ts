import { renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHmisRelink } from './useHmisRelink';

const mocks = vi.hoisted(() => ({
  linkHmisSession: vi.fn(),
  refetchUser: vi.fn(),
  readCookies: vi.fn(),
  markMarker: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.linkHmisSession],
}));

vi.mock('../../providers/user/UserProvider', () => ({
  useUser: () => ({ refetchUser: mocks.refetchUser }),
}));

vi.mock('../api/readClarityCookieHeaderHmis', () => ({
  readClarityCookieHeaderHmis: mocks.readCookies,
}));

vi.mock('../api/hmisDeviceMarkerHmis', () => ({
  markHmisDeviceSessionHmis: mocks.markMarker,
}));

const renderRelink = async () => {
  const { result } = await renderHook(() => useHmisRelink('https://api.test'));
  return result;
};

describe('useHmisRelink', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readCookies.mockResolvedValue('cookie=1');
    mocks.refetchUser.mockResolvedValue(undefined);
    mocks.markMarker.mockResolvedValue(undefined);
  });

  it('marks the device after a successful exchange and refreshes the user', async () => {
    mocks.linkHmisSession.mockResolvedValue({
      data: { hmisSessionLink: { __typename: 'HmisLoginSuccess' } },
      error: undefined,
    });

    const result = await renderRelink();

    await expect(result.current()).resolves.toBe(true);
    expect(mocks.markMarker).toHaveBeenCalledTimes(1);
    expect(mocks.refetchUser).toHaveBeenCalledTimes(1);
  });

  it('does not mark the device when Clarity rejects the exchange', async () => {
    mocks.linkHmisSession.mockResolvedValue({
      data: { hmisSessionLink: { __typename: 'HmisLoginError' } },
      error: undefined,
    });

    const result = await renderRelink();

    await expect(result.current()).resolves.toBe(false);
    expect(mocks.markMarker).not.toHaveBeenCalled();
    expect(mocks.refetchUser).not.toHaveBeenCalled();
  });

  it('does not exchange without a Clarity cookie', async () => {
    mocks.readCookies.mockResolvedValue(null);

    const result = await renderRelink();

    await expect(result.current()).resolves.toBe(false);
    expect(mocks.linkHmisSession).not.toHaveBeenCalled();
    expect(mocks.markMarker).not.toHaveBeenCalled();
  });

  it('does not retry inside the cooldown', async () => {
    mocks.linkHmisSession.mockResolvedValue({
      data: { hmisSessionLink: { __typename: 'HmisLoginSuccess' } },
      error: undefined,
    });

    const result = await renderRelink();

    await expect(result.current()).resolves.toBe(true);
    await expect(result.current()).resolves.toBe(false);
    expect(mocks.linkHmisSession).toHaveBeenCalledTimes(1);
    expect(mocks.markMarker).toHaveBeenCalledTimes(1);
  });
});
