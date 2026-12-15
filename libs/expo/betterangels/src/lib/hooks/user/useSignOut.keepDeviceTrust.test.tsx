import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useSignOut from './useSignOut';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(() => Promise.resolve()),
  clearLocalSession: vi.fn(() => Promise.resolve()),
  clearReferralDraft: vi.fn(),
}));

vi.mock('@apollo/client', () => ({
  gql: (strings: TemplateStringsArray) => strings.join(''),
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.logout, { loading: false, error: undefined }],
}));

vi.mock('../../draft/referralDraftStorage', () => ({
  endReferralDraftSession: mocks.clearReferralDraft,
}));

vi.mock('./useClearLocalSession', () => ({
  default: () => mocks.clearLocalSession,
}));

describe('useSignOut device trust', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks the local teardown to keep device trust', async () => {
    const { result } = await renderHook(() => useSignOut());

    await act(async () => {
      await result.current.signOut();
    });

    expect(mocks.clearLocalSession).toHaveBeenCalledWith({
      keepDeviceTrust: true,
    });
  });
});
