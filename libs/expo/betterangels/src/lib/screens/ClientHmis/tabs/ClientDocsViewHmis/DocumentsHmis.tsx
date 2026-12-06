import type { ClientFile, FileName } from '@monorepo/expo/shared/clients';
import { FolderIcon, FolderOpenIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { Accordion } from '@monorepo/expo/shared/ui-components';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Alert, View } from 'react-native';
import * as R from 'remeda';
import { useSnackbar } from '../../../../hooks';
import {
  HMIS_QUERY_KEY_ROOT,
  isAuthErrorHmisDirect,
} from '../../../../hmisDirect/api';
import {
  useHmisApiClient,
  useHmisFileHeadersHmis,
  useHmisSignOut,
} from '../../../../hmisDirect/hooks';
import { DocumentItemHmis } from './DocumentItemHmis';

export interface DocumentsHmisProps {
  expanded: undefined | string | null;
  setExpanded: (expanded: undefined | string | null) => void;
  accordionKey: string;
  title: string;
  data: ClientFile[];
  fileNames: FileName[];
  clientId?: string;
  hmisId?: string;
}

export default function DocumentsHmis({
  expanded,
  setExpanded,
  accordionKey,
  title,
  data,
  fileNames,
  clientId,
  hmisId,
}: DocumentsHmisProps) {
  const { headers, baseUrl } = useHmisFileHeadersHmis();
  const { apiClient } = useHmisApiClient();
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();
  const forceSignOut = useHmisSignOut();

  const isExpanded = expanded === accordionKey;
  const fileNameMap = useMemo(
    () => R.indexBy(fileNames, (n) => n.id),
    [fileNames],
  );

  const handleDelete = useCallback(
    (fileId: number) => {
      if (!hmisId) return;

      const remove = async () => {
        try {
          await apiClient.deleteClientFile(hmisId, fileId);
          await queryClient.invalidateQueries({
            queryKey: [HMIS_QUERY_KEY_ROOT, 'clientFiles'],
          });
        } catch (error) {
          // A dead session found by this mutation never reaches the query
          // watcher, so handle the forced sign-out here too.
          if (isAuthErrorHmisDirect(error)) {
            await forceSignOut();

            return;
          }

          // The error carries the request/response; log the shape only.
          console.error('[ClientDocsViewHmis] delete failed', {
            name: error instanceof Error ? error.name : 'unknown',
          });
          showSnackbar({
            message: 'Sorry, this document could not be deleted.',
            type: 'error',
          });
        }
      };

      Alert.alert(
        'Delete document?',
        'This removes the document from Clarity.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: remove },
        ],
      );
    },
    [apiClient, forceSignOut, hmisId, queryClient, showSnackbar],
  );

  const handlePress = useCallback(
    (id: number, params: { label: string; createdAt: string }) => {
      router.navigate({
        pathname: `/hmis-file/${id}`,
        params: { ...params, clientId, hmisId },
      });
    },
    [clientId, hmisId],
  );

  return (
    <Accordion
      icon={isExpanded ? <FolderOpenIcon /> : <FolderIcon />}
      borderWidth={1}
      borderColor={Colors.PRIMARY_LIGHT}
      borderRadius={Radiuses.xs}
      bg={Colors.PRIMARY_EXTRA_LIGHT}
      expanded={expanded}
      setExpanded={() => setExpanded(isExpanded ? null : accordionKey)}
      title={title}
    >
      {isExpanded && (
        <View
          style={{
            gap: Spacings.xs,
            paddingVertical: Spacings.sm,
            paddingHorizontal: Spacings.xs,
            backgroundColor: Colors.WHITE,
          }}
        >
          {data.map((file, idx) => (
            <DocumentItemHmis
              key={file.id ?? idx}
              file={file}
              fileNameMap={fileNameMap}
              baseUrl={baseUrl}
              headers={headers}
              onPress={handlePress}
              onDelete={() => handleDelete(file.id)}
              clientId={clientId}
            />
          ))}
        </View>
      )}
    </Accordion>
  );
}
