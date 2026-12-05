import { render, screen, waitFor } from '@testing-library/react-native';
import { View } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HmisRelink } from './HmisRelink';

const mocks = vi.hoisted(() => ({
  useUser: vi.fn(),
  useAppState: vi.fn(),
  useHmisRelink: vi.fn(),
  hasHmisDeviceMarkerHmis: vi.fn(),
}));

vi.mock('../../providers/user/UserProvider', () => ({
  useUser: mocks.useUser,
}));

vi.mock('../hooks/useHmisApiClient', () => ({
  useHmisApiClient: () => ({
    baseUrl: 'https://api.dev.betterangels.la',
    apiClient: {},
  }),
}));

vi.mock('../../hooks/appState/useAppState', () => ({
  default: mocks.useAppState,
}));

vi.mock('../hooks/useHmisRelink', () => ({
  useHmisRelink: mocks.useHmisRelink,
}));

vi.mock('../api/hmisDeviceMarkerHmis', () => ({
  hasHmisDeviceMarkerHmis: mocks.hasHmisDeviceMarkerHmis,
}));

const renderRelink = async () => {
  await render(
    <View>
      <HmisRelink />
    </View>,
  );
};

describe('HmisRelink', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAppState.mockReturnValue({ appBecameActive: true });
    mocks.hasHmisDeviceMarkerHmis.mockResolvedValue(true);
  });

  it('does nothing while the user is still loading', async () => {
    const relink = vi.fn().mockResolvedValue(undefined);
    mocks.useUser.mockReturnValue({ user: undefined });
    mocks.useHmisRelink.mockReturnValue(relink);

    await renderRelink();

    expect(relink).not.toHaveBeenCalled();
  });

  it('does not relink a session that is already HMIS-authenticated', async () => {
    const relink = vi.fn().mockResolvedValue(undefined);
    mocks.useUser.mockReturnValue({ user: { id: '1', isHmisUser: true } });
    mocks.useHmisRelink.mockReturnValue(relink);

    await renderRelink();

    expect(relink).not.toHaveBeenCalled();
  });

  it('does not relink a device that has never used HMIS', async () => {
    const relink = vi.fn().mockResolvedValue(undefined);
    mocks.useUser.mockReturnValue({ user: { id: '1', isHmisUser: false } });
    mocks.useHmisRelink.mockReturnValue(relink);
    mocks.hasHmisDeviceMarkerHmis.mockResolvedValue(false);

    await renderRelink();

    await waitFor(() =>
      expect(mocks.hasHmisDeviceMarkerHmis).toHaveBeenCalled(),
    );
    expect(relink).not.toHaveBeenCalled();
  });

  it('relinks once for a BA session', async () => {
    const relink = vi.fn().mockResolvedValue(undefined);
    mocks.useUser.mockReturnValue({ user: { id: '1', isHmisUser: false } });
    mocks.useHmisRelink.mockReturnValue(relink);

    await renderRelink();

    await waitFor(() => expect(relink).toHaveBeenCalledTimes(1));
  });

  it('does not start a second relink while one is in flight', async () => {
    let resolveRelink: () => void = () => undefined;
    const relink = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRelink = resolve;
        }),
    );
    mocks.useUser.mockReturnValue({ user: { id: '1', isHmisUser: false } });
    mocks.useHmisRelink.mockReturnValue(relink);

    const { rerender } = await render(
      <View>
        <HmisRelink />
      </View>,
    );

    // A second active transition while the first request is still open must not
    // start another.
    mocks.useAppState.mockReturnValue({ appBecameActive: false });
    await rerender(
      <View>
        <HmisRelink />
      </View>,
    );
    mocks.useAppState.mockReturnValue({ appBecameActive: true });
    await rerender(
      <View>
        <HmisRelink />
      </View>,
    );

    expect(relink).toHaveBeenCalledTimes(1);
    expect(screen).toBeTruthy();

    resolveRelink();
  });
});
