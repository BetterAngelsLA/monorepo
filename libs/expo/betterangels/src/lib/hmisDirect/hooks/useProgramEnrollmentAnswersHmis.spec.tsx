import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HmisDirectClientProgramItem } from '../api/types';
import { useProgramEnrollmentAnswersHmis } from './useProgramEnrollmentAnswersHmis';

const mocks = vi.hoisted(() => ({
  getScreen: vi.fn(),
  getClientProgramScreen: vi.fn(),
}));

vi.mock('../api', () => ({
  ErrorHmisDirect: class ErrorHmisDirect extends Error {},
  HMIS_QUERY_KEY_ROOT: 'hmisDirect',
  HMIS_QUERY_STALE_TIME_MS: 0,
}));

vi.mock('./useHmisApiClient', () => ({
  useHmisApiClient: () => ({
    apiClient: {
      getScreen: mocks.getScreen,
      getClientProgramScreen: mocks.getClientProgramScreen,
    },
    baseUrl: 'https://clarity.test',
  }),
}));

const clientProgram = (screenValues: Record<string, unknown>) =>
  ({
    id: 591,
    start_date: '2026-12-08',
    end_date: null,
    program: {
      name: 'Housing Program 01',
      template: { enroll_screen: 246 },
    },
    enrollment: { id: 1112, screenValues },
  }) as HmisDirectClientProgramItem;

const renderAnswers = async (item: HmisDirectClientProgramItem) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return await renderHook(
    () => useProgramEnrollmentAnswersHmis('client-1', item),
    { wrapper },
  );
};

describe('useProgramEnrollmentAnswersHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getScreen.mockResolvedValue({
      data: { id: 246, screenFields: [] },
    });
  });

  it('uses list screen values without a second screen request', async () => {
    const item = clientProgram({ prior_residence: '116' });
    const { result } = await renderAnswers(item);

    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data?.screenValues).toEqual({
      prior_residence: '116',
    });
    expect(mocks.getClientProgramScreen).not.toHaveBeenCalled();
  });

  it('falls back to the client program screen when list values are empty', async () => {
    mocks.getClientProgramScreen.mockResolvedValue({
      data: { id: 1112, screenValues: { prior_residence: '116' } },
    });

    const item = clientProgram({});
    const { result } = await renderAnswers(item);

    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(mocks.getClientProgramScreen).toHaveBeenCalledWith(
      'client-1',
      591,
      'enroll',
      1112,
    );
    expect(result.current.data?.screenValues).toEqual({
      prior_residence: '116',
    });
  });
});
