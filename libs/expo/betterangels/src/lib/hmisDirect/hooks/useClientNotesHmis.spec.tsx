import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorHmisDirect, type HmisDirectRequestDebugInfo } from '../api';
import { nextPageHmis } from './paginationHmis';
import { useClientNotesHmis } from './useClientNotesHmis';

const mocks = vi.hoisted(() => ({
  createApiClientHmis: vi.fn(),
  getClientNotes: vi.fn(),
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

      return { getClientNotes: mocks.getClientNotes };
    },
  };
});

// The literal sandbox host, not `HMIS_DIRECT_BASE_URLS.sandbox`: reading the
// expected value from the constant the resolver reads would pass even if that
// bucket pointed at production.
const SANDBOX_BASE_URL = 'https://betterangels-sandbox.clarityhs.com';

const debugInfo = (
  overrides: Partial<HmisDirectRequestDebugInfo> = {},
): HmisDirectRequestDebugInfo => ({
  url: `${SANDBOX_BASE_URL}/api1/clients/client-1/client-notes?page=1`,
  hasAuthToken: true,
  authDomain: 'betterangels-sandbox.clarityhs.com',
  response: null,
  ...overrides,
});

const notesPage = (
  items: { id: number; title?: string }[],
  meta: Record<string, number> | undefined,
) => ({
  data: { items, ...(meta ? { _meta: meta } : {}) },
  debugInfo: debugInfo(),
});

const renderNotes = async (id: string) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return await renderHook(() => useClientNotesHmis(id), { wrapper });
};

describe('nextPageHmis', () => {
  it('asks for the next page while Clarity reports more', () => {
    expect(
      nextPageHmis(
        notesPage([{ id: 1 }], {
          current_page: 1,
          page_count: 3,
          per_page: 50,
        }),
        1,
      ),
    ).toBe(2);
  });

  it('stops on the last page Clarity reports', () => {
    expect(
      nextPageHmis(
        notesPage([{ id: 1 }], {
          current_page: 3,
          page_count: 3,
          per_page: 50,
        }),
        3,
      ),
    ).toBeUndefined();
  });

  it('falls back to total_count when page_count is missing', () => {
    expect(
      nextPageHmis(
        notesPage([{ id: 1 }], {
          current_page: 1,
          per_page: 1,
          total_count: 2,
        }),
        1,
      ),
    ).toBe(2);

    expect(
      nextPageHmis(
        notesPage([{ id: 1 }, { id: 2 }], {
          current_page: 2,
          per_page: 1,
          total_count: 2,
        }),
        2,
      ),
    ).toBeUndefined();
  });

  it('treats a response without meta as the only page', () => {
    expect(nextPageHmis(notesPage([{ id: 1 }], undefined), 1)).toBeUndefined();
  });
});

describe('useClientNotesHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('merges pages and stops when Clarity reports no more', async () => {
    mocks.getClientNotes.mockImplementation(
      (_id: string, { page: pageNumber }: { page: number }) =>
        Promise.resolve(
          pageNumber === 1
            ? notesPage([{ id: 1 }, { id: 2 }], {
                current_page: 1,
                page_count: 2,
                per_page: 2,
                total_count: 3,
              })
            : notesPage([{ id: 3 }], {
                current_page: 2,
                page_count: 2,
                per_page: 2,
                total_count: 3,
              }),
        ),
    );

    const { result } = await renderNotes('client-1');

    await waitFor(() => expect(result.current.notes).toHaveLength(2));
    expect(result.current.total).toBe(3);
    expect(result.current.hasMore).toBe(true);
    expect(mocks.getClientNotes).toHaveBeenCalledWith('client-1', { page: 1 });

    await act(async () => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.notes).toHaveLength(3));
    expect(mocks.getClientNotes).toHaveBeenCalledWith('client-1', { page: 2 });
    expect(result.current.hasMore).toBe(false);
  });

  it('does not repeat a note that shifts onto a later page', async () => {
    // Clarity orders newest first, so a note written between the two requests
    // pushes one note from page 1 onto page 2.
    mocks.getClientNotes.mockImplementation(
      (_id: string, { page: pageNumber }: { page: number }) =>
        Promise.resolve(
          pageNumber === 1
            ? notesPage([{ id: 1 }, { id: 2 }], {
                current_page: 1,
                page_count: 2,
                per_page: 2,
              })
            : notesPage([{ id: 2 }, { id: 3 }], {
                current_page: 2,
                page_count: 2,
                per_page: 2,
              }),
        ),
    );

    const { result } = await renderNotes('client-1');

    await waitFor(() => expect(result.current.notes).toHaveLength(2));

    await act(async () => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.notes).toHaveLength(3));
    expect(result.current.notes.map((note) => note.id)).toEqual([1, 2, 3]);
  });

  it('exposes the failed request debug info and no notes', async () => {
    const requestDebugInfo = debugInfo({ status: 401 });
    mocks.getClientNotes.mockRejectedValue(
      new ErrorHmisDirect(
        'Unauthorized - please log in again.',
        401,
        requestDebugInfo,
      ),
    );

    const { result } = await renderNotes('client-1');

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.notes).toEqual([]);
    expect(result.current.debugInfo).toEqual(requestDebugInfo);
  });

  it('stays disabled until an id is available', async () => {
    await renderNotes('');

    expect(mocks.getClientNotes).not.toHaveBeenCalled();
  });
});
