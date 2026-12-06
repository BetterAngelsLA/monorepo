import type { FileCategory, FileName } from '@monorepo/expo/shared/clients';
import { useQuery } from '@tanstack/react-query';
import {
  fetchAllPagesHmisDirect,
  HMIS_QUERY_KEY_ROOT,
} from '../../hmisDirect/api';
import { useHmisApiClient } from '../../hmisDirect/hooks';

import {
  FileCategoriesArraySchemaHmis,
  FileNamesArraySchemaHmis,
} from './schemas';
import { validateNameCategories } from './validateNameCategories';

type TResult = {
  categories: FileCategory[];
  fileNames: FileName[];
  loading: boolean;
  error: Error | null;
};

export function useFileCategoryAndNamesHmis(): TResult {
  const { apiClient, baseUrl } = useHmisApiClient();

  const query = useQuery({
    queryKey: [HMIS_QUERY_KEY_ROOT, 'file-upload-metadata', baseUrl],
    staleTime: 5 * 60 * 60_000, // 5 hours
    gcTime: 12 * 60 * 60_000, // 12 hours
    retry: 1,
    refetchOnMount: false,

    queryFn: async () => {
      const [categories, fileNames] = await Promise.all([
        fetchAllPagesHmisDirect<FileCategory>((page) =>
          apiClient.getFileCategories({ page: String(page), per_page: '50' }),
        ),
        fetchAllPagesHmisDirect<FileName>((page) =>
          apiClient.getFileNames({ page: String(page), per_page: '50' }),
        ),
      ]);

      const categoriesResult =
        FileCategoriesArraySchemaHmis.safeParse(categories);

      if (!categoriesResult.success) {
        const msg =
          '[useFileCategoryAndNamesHmis] Invalid file category schema';
        console.error(msg, categoriesResult.error);
        throw new Error(msg);
      }

      const fileNamesResult = FileNamesArraySchemaHmis.safeParse(fileNames);

      if (!fileNamesResult.success) {
        const msg = '[useFileCategoryAndNamesHmis] Invalid file name schema';
        console.error(msg, fileNamesResult.error);
        throw new Error(msg);
      }

      const validationError = validateNameCategories({
        categories: categoriesResult.data,
        fileNames: fileNamesResult.data,
      });

      if (validationError) {
        console.error(
          '[useFileCategoryAndNamesHmis] Cross-reference validation failed',
          validationError,
        );
        throw validationError;
      }

      return {
        categories: categoriesResult.data,
        fileNames: fileNamesResult.data,
      };
    },
  });

  return {
    categories: query.data?.categories ?? [],
    fileNames: query.data?.fileNames ?? [],
    loading: query.isPending,
    error: query.error,
  };
}
