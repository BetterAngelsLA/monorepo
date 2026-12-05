import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorHmisDirect, type HmisDirectRequestDebugInfo } from '../api';
import { useClientNoteHmis } from './useClientNoteHmis';

const mocks = vi.hoisted(() => ({
  createApiClientHmis: vi.fn(),
  getClientNote: vi.fn(),
}));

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

vi.mock('@monorepo/ba-platform', () => ({
  useApiConfig: () => ({ apiUrl: 'https://api.dev.betterangels.la' }),
}));

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();

  return {
    ...actual,
    createApiClientHmis: (baseUrl: string) => {
      mocks.createApiClientHmis(baseUrl);

      return { getClientNote: mocks.getClientNote };
    },
  };
});

/**
 * The literal sandbox host, not `HMIS_DIRECT_BASE_URLS.sandbox`: reading the
 * expected value from the constant the resolver reads would pass even if that
 * bucket pointed at production.
 *
 * `api.dev` resolves here (see resolveHmisBaseUrl).
 */
const SANDBOX_BASE_URL = 'https://betterangels-sandbox.clarityhs.com';

const debugInfo = (
  overrides: Partial<HmisDirectRequestDebugInfo> = {},
): HmisDirectRequestDebugInfo => ({
  url: `${SANDBOX_BASE_URL}/api1/clients/client-1/client-notes/418`,
  hasAuthToken: true,
  authDomain: 'betterangels-sandbox.clarityhs.com',
  response: null,
  ...overrides,
});

/** Lets pending effects and promise callbacks run before asserting. */
const flushAsyncWork = () => act(async () => undefined);

const renderNote = async (clientHmisId: string, noteHmisId: string) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return await renderHook(
    () => useClientNoteHmis(clientHmisId, noteHmisId),
    { wrapper },
  );
};

describe('useClientNoteHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads the note through the resolved HMIS host and unwraps data/debugInfo', async () => {
    const note = { id: 418, title: 'Check in', note: '<p>Met at the shelter</p>' };
    const requestDebugInfo = debugInfo();

    mocks.getClientNote.mockResolvedValue({
      data: note,
      debugInfo: requestDebugInfo,
    });

    const { result } = await renderNote('client-1', '418');

    await waitFor(() => expect(result.current.data).toEqual(note));

    expect(mocks.getClientNote).toHaveBeenCalledWith('client-1', '418');
    expect(mocks.createApiClientHmis).toHaveBeenCalledWith(SANDBOX_BASE_URL);
    expect(result.current.debugInfo).toEqual(requestDebugInfo);
  });

  it('surfaces the request debug info when the fetch fails', async () => {
    const requestDebugInfo = debugInfo({ status: 401 });

    mocks.getClientNote.mockRejectedValue(
      new ErrorHmisDirect(
        'Unauthorized - please log in again.',
        401,
        requestDebugInfo,
      ),
    );

    const { result } = await renderNote('client-1', '418');

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBeInstanceOf(ErrorHmisDirect);
    expect(result.current.data).toBeUndefined();
    expect(result.current.debugInfo).toEqual(requestDebugInfo);
  });

  it('stays disabled until both ids are available', async () => {
    await renderNote('', '418');
    await renderNote('client-1', '');

    await flushAsyncWork();

    expect(mocks.getClientNote).not.toHaveBeenCalled();
  });
});
