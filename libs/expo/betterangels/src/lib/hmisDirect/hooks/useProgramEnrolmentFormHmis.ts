import { useQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import type { HmisDirectAvailableProgram } from '../api/types';
import { useHmisApiClient } from './useHmisApiClient';

export const getProgramEnrolmentFormHmisQueryKey = (
  baseUrl: string,
  clientHmisId: string,
  programHmisId: number,
  screenId: number,
) =>
  [
    HMIS_QUERY_KEY_ROOT,
    'programEnrolmentForm',
    baseUrl,
    clientHmisId,
    programHmisId,
    screenId,
  ] as const;

/**
 * The Clarity screen and empty enrollment that define one program's form.
 *
 * Both are Clarity-owned and come from the same request pair the web app makes
 * when it opens the enrollment workflow.
 */
export function useProgramEnrolmentFormHmis(
  clientHmisId: string,
  program: HmisDirectAvailableProgram | null,
) {
  const { apiClient, baseUrl } = useHmisApiClient();
  const screenId = program?.template?.enroll_screen ?? null;

  const query = useQuery({
    queryKey: getProgramEnrolmentFormHmisQueryKey(
      baseUrl,
      clientHmisId,
      program?.id ?? 0,
      screenId ?? 0,
    ),
    queryFn: async () => {
      if (!program || !screenId) {
        throw new Error('This program has no enrollment screen.');
      }

      const [screen, empty] = await Promise.all([
        apiClient.getScreen(screenId),
        apiClient.getEmptyEnrolment(clientHmisId, program.id),
      ]);

      return {
        screen: screen.data,
        emptyScreenValues: empty.data.screenValues,
      };
    },
    enabled: !!clientHmisId && !!program && !!screenId,
    retry: false,
    staleTime: HMIS_QUERY_STALE_TIME_MS,
  });

  const errorDebugInfo =
    query.error instanceof ErrorHmisDirect ? query.error.debugInfo : null;

  const debugInfo: HmisDirectRequestDebugInfo | null = errorDebugInfo ?? null;

  return { ...query, debugInfo };
}
