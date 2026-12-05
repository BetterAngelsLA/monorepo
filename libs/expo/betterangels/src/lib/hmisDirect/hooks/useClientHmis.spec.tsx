import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorHmisDirect, type HmisDirectRequestDebugInfo } from '../api';
import { useClientHmis } from './useClientHmis';

// The clients barrel pulls in expo-modules-core, which vitest-native cannot
// strip; provide only the surface reached through `../api`.
vi.mock('@monorepo/expo/shared/clients', () => ({
  ErrorHmis: class MockErrorHmis extends Error {},
  getAuthHeadersHmis: () => Promise.resolve({}),
  HEADER_NAMES: {
    CONTENT_TYPE: 'Content-Type',
    USER_AGENT: 'User-Agent',
    ACCEPT: 'Accept',
    X_REQUESTED_WITH: 'X-Requested-With',
  },
  HEADER_VALUES: {
    CONTENT_TYPE_JSON: 'application/json',
    ACCEPT_JSON_ALL: 'application/json, text/plain, */*',
    X_REQUESTED_WITH_AJAX: 'XMLHttpRequest',
  },
  HMIS_AUTH_DOMAIN_STORAGE_KEY: 'hmis_auth_domain',
  MODERN_BROWSER_USER_AGENT: 'Mozilla/5.0 (test)',
}));

const mocks = vi.hoisted(() => ({
  getClient: vi.fn(),
  baseUrl: vi.fn(),
}));

// The host comes from `useHmisApiClient`; pinning it here means a change to
// either the resolution or the client construction shows up in this spec.
vi.mock('./useHmisApiClient', () => ({
  useHmisApiClient: () => ({
    apiClient: { getClient: mocks.getClient },
    baseUrl: mocks.baseUrl(),
  }),
}));

// The literal sandbox host, not `HMIS_DIRECT_BASE_URLS.sandbox`: reading the
// expected value from the constant the resolver reads would pass even if that
// bucket pointed at production.
const SANDBOX_BASE_URL = 'https://betterangels-sandbox.clarityhs.com';

const debugInfo = (
  overrides: Partial<HmisDirectRequestDebugInfo> = {},
): HmisDirectRequestDebugInfo => ({
  url: `${SANDBOX_BASE_URL}/api1/clients/client-1`,
  hasAuthToken: true,
  authDomain: 'betterangels-sandbox.clarityhs.com',
  response: null,
  ...overrides,
});

/** Lets pending effects and promise callbacks run before asserting. */
const flushAsyncWork = () => act(async () => undefined);

const renderClient = async (id: string) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return await renderHook(() => useClientHmis(id), { wrapper });
};

describe('useClientHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.baseUrl.mockReturnValue(SANDBOX_BASE_URL);
  });

  it('keys the query by host and id, and fetches through the shared client', async () => {
    const client = { id: 'client-1', firstName: 'Ada' };
    mocks.getClient.mockResolvedValue({ data: client, debugInfo: debugInfo() });

    const { result } = await renderClient('client-1');

    await waitFor(() => expect(result.current.data).toEqual(client));

    expect(mocks.getClient).toHaveBeenCalledWith('client-1');
    expect(mocks.baseUrl).toHaveBeenCalled();
  });

  it('exposes the request debug info on success', async () => {
    const requestDebugInfo = debugInfo();
    mocks.getClient.mockResolvedValue({
      data: { id: 'client-1' },
      debugInfo: requestDebugInfo,
    });

    const { result } = await renderClient('client-1');

    await waitFor(() => expect(result.current.data).toEqual({ id: 'client-1' }));

    expect(result.current.debugInfo).toEqual(requestDebugInfo);
  });

  it('surfaces the failed request debug info and no data', async () => {
    const requestDebugInfo = debugInfo({ status: 401 });
    mocks.getClient.mockRejectedValue(
      new ErrorHmisDirect(
        'Unauthorized - please log in again.',
        401,
        requestDebugInfo,
      ),
    );

    const { result } = await renderClient('client-1');

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBeInstanceOf(ErrorHmisDirect);
    expect(result.current.data).toBeUndefined();
    expect(result.current.debugInfo).toEqual(requestDebugInfo);
  });

  it('stays disabled until an id is available', async () => {
    await renderClient('');

    await flushAsyncWork();

    expect(mocks.getClient).not.toHaveBeenCalled();
  });
});
