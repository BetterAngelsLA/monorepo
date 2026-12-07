import type { ClientFile } from '@monorepo/expo/shared/clients';
import { useQuery } from '@tanstack/react-query';
import {
  fetchAllPagesHmisDirect,
  HMIS_QUERY_KEY_ROOT,
} from '../../hmisDirect/api';
import { useHmisApiClient } from '../../hmisDirect/hooks';

const CLIENT_FILE_FIELDS =
  'id,ref_category,ref_file_name,ref_agency,name,is_program_file,file.id,file.added_date,file.filename,file.filesize,category,fileName';

/** Every cached client-file list, for prefix invalidation after a write. */
export const CLIENT_FILES_QUERY_KEY = [
  HMIS_QUERY_KEY_ROOT,
  'clientFiles',
] as const;

const getClientFilesQueryKey = (baseUrl: string, hmisId?: string) => [
  ...CLIENT_FILES_QUERY_KEY,
  baseUrl,
  hmisId,
];

export function useClientFiles(hmisId?: string) {
  const { apiClient, baseUrl } = useHmisApiClient();

  return useQuery({
    queryKey: getClientFilesQueryKey(baseUrl, hmisId),
    queryFn: async (): Promise<ClientFile[]> => {
      if (!hmisId) return [];

      return fetchAllPagesHmisDirect((page) =>
        apiClient.getClientFiles(hmisId, {
          page: String(page),
          per_page: '50',
          fields: CLIENT_FILE_FIELDS,
        }),
      );
    },
    enabled: !!hmisId,
  });
}
