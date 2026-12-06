import type { ClientFile } from '@monorepo/expo/shared/clients';
import { useQuery } from '@tanstack/react-query';
import {
  fetchAllPagesHmisDirect,
  HMIS_QUERY_KEY_ROOT,
} from '../../hmisDirect/api';
import { useHmisApiClient } from '../../hmisDirect/hooks';

const CLIENT_FILE_FIELDS =
  'id,ref_category,ref_file_name,ref_agency,name,is_program_file,file.id,file.added_date,file.filename,file.filesize,category,fileName';

export const getClientFilesQueryKey = (baseUrl: string, hmisId?: string) => [
  HMIS_QUERY_KEY_ROOT,
  'clientFiles',
  baseUrl,
  hmisId,
];

export function useClientFiles(clientId?: string, hmisId?: string) {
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
    enabled: !!clientId && !!hmisId,
  });
}
