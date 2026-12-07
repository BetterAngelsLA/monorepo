import type { ClientFile, FileName } from '@monorepo/expo/shared/clients';
import { FolderIcon, FolderOpenIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { Accordion } from '@monorepo/expo/shared/ui-components';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import * as R from 'remeda';
import { useHmisFileHeadersHmis } from '../../../../hmisDirect/hooks';
import { DocumentItemHmis } from './DocumentItemHmis';
import { HmisDocumentMenuSheet } from './HmisDocumentMenuSheet';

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
  const [deletingIds, setDeletingIds] = useState<Set<number>>(() => new Set());
  const [selected, setSelected] = useState<{
    file: ClientFile;
    label: string;
    createdAt: string;
    fileTypeLabel: string;
  }>();

  // Once the refreshed list no longer has a pending file, its id can leave
  // the disabled set. Until then the row stays disabled, even if the refetch
  // failed or was paused.
  useEffect(() => {
    setDeletingIds((current) => {
      const next = new Set(
        [...current].filter((id) => data.some((file) => file.id === id)),
      );

      return next.size === current.size ? current : next;
    });
  }, [data]);

  // A refetch can remove the selected file (another worker deleted it). Close
  // the sheet instead of leaving View/Delete pointed at a missing document.
  useEffect(() => {
    if (selected && !data.some((file) => file.id === selected.file.id)) {
      setSelected(undefined);
    }
  }, [data, selected]);

  const isExpanded = expanded === accordionKey;
  const fileNameMap = useMemo(
    () => R.indexBy(fileNames, (n) => n.id),
    [fileNames],
  );

  const handlePress = useCallback(
    (
      id: number,
      params: { label: string; createdAt: string; fileTypeLabel: string },
    ) => {
      const file = data.find((item) => item.id === id);

      if (file && !deletingIds.has(file.id)) {
        setSelected({ file, ...params });
      }
    },
    [data, deletingIds],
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
              clientId={clientId}
              disabled={deletingIds.has(file.id)}
              testId={`hmis-document-${file.id}`}
            />
          ))}
        </View>
      )}
      {!!selected && (
        <HmisDocumentMenuSheet
          key={selected.file.id}
          clientId={clientId}
          fileId={selected.file.id}
          fileTypeLabel={selected.fileTypeLabel}
          hmisId={hmisId}
          label={selected.label}
          createdAt={selected.createdAt}
          onClose={() =>
            setSelected((current) =>
              current === selected ? undefined : current,
            )
          }
          onDeletingChange={(deleting) =>
            setDeletingIds((current) => {
              const next = new Set(current);

              if (deleting) {
                next.add(selected.file.id);
              } else {
                next.delete(selected.file.id);
              }

              return next;
            })
          }
        />
      )}
    </Accordion>
  );
}
