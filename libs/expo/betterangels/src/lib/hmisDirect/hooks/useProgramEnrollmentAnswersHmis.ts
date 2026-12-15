import { useQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import type { HmisDirectClientProgramItem } from '../api/types';
import { useHmisApiClient } from './useHmisApiClient';

export function useProgramEnrollmentAnswersHmis(
  clientHmisId: string,
  clientProgram: HmisDirectClientProgramItem,
) {
  const { apiClient, baseUrl } = useHmisApiClient();
  const screenId = clientProgram.program?.template?.enroll_screen;
  const enrollmentId = clientProgram.enrollment?.id;

  const query = useQuery({
    queryKey: [
      HMIS_QUERY_KEY_ROOT,
      'programEnrollmentAnswers',
      baseUrl,
      clientHmisId,
      clientProgram.id,
      enrollmentId,
      clientProgram.enrollment?.screenValues,
    ],
    queryFn: async () => {
      if (!screenId || !enrollmentId) {
        return null;
      }

      const screen = await apiClient.getScreen(screenId);
      const listValues = clientProgram.enrollment?.screenValues;

      if (listValues && Object.keys(listValues).length > 0) {
        return { screen: screen.data, screenValues: listValues };
      }

      const enrollment = await apiClient.getClientProgramScreen(
        clientHmisId,
        clientProgram.id,
        'enroll',
        enrollmentId,
      );

      return {
        screen: screen.data,
        screenValues: enrollment.data.screenValues ?? {},
      };
    },
    enabled: !!clientHmisId && !!screenId && !!enrollmentId,
    retry: false,
    staleTime: HMIS_QUERY_STALE_TIME_MS,
  });

  const debugInfo: HmisDirectRequestDebugInfo | null =
    query.error instanceof ErrorHmisDirect ? query.error.debugInfo : null;

  return { ...query, debugInfo };
}
