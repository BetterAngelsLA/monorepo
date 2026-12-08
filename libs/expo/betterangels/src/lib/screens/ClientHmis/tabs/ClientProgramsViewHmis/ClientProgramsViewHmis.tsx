import { FolderIcon, PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { IconButton, TextBold } from '@monorepo/expo/shared/ui-components';
import { StyleSheet, View } from 'react-native';
import { FocusedInfiniteList } from '../../../../ui-components/InfiniteList/FocusedInfiniteList';
import { pagePaddingHorizontal } from '../../../../static';
import { DebugRow } from '../../../../hmisDirect/components';
import { useClientProgramsHmis } from '../../../../hmisDirect/hooks';
import { useModalScreen } from '../../../../providers';
import { HmisEmptyState } from '../../HmisEmptyState';
import { hmisEmptyProgramsCopy } from '../../hmisEmptyCopy';
import { ProgramCard } from './components';
import { ProgramFormModalHmis } from './ProgramFormModalHmis';
import { ExitProgramModalHmis } from './ExitProgramModalHmis';
import { ProgramDetailModalHmis } from './ProgramDetailModalHmis';

const PROGRAMS_ERROR_TITLE = 'HMIS programs failed';

type TProps = {
  hmisClientId: string;
};

/**
 * Programs tab — Clarity's client program enrollments
 * as plain read-only cards in Clarity's default ordering (newest start date
 * first). Not paginated yet: fetches the first page only.
 */
export function ClientProgramsViewHmis(props: TProps) {
  const { hmisClientId } = props;
  const { showModalScreen } = useModalScreen();

  const { data, debugInfo, error, isFetching, isError, isRefetching, refetch } =
    useClientProgramsHmis(hmisClientId);

  const items = data?.items ?? [];
  const errorMessage = error instanceof Error ? error.message : undefined;

  const openExit = (item: (typeof items)[number]) => {
    const exitScreenId = item.program?.template?.exit_screen;
    if (!exitScreenId) return;

    showModalScreen({
      presentation: 'fullScreenModal',
      title: 'Exit program',
      header: { closeLabel: 'Cancel' },
      renderContent: ({ close }) => (
        <ExitProgramModalHmis
          clientHmisId={hmisClientId}
          clientProgram={item}
          exitScreenId={exitScreenId}
          onClose={close}
          onExited={() => void refetch()}
        />
      ),
    });
  };

  const openDetails = (item: (typeof items)[number]) => {
    showModalScreen({
      presentation: 'fullScreenModal',
      title: 'Program',
      header: { closeLabel: 'Done' },
      renderContent: ({ close }) => (
        <ProgramDetailModalHmis
          clientHmisId={hmisClientId}
          item={item}
          onUnenroll={() => {
            close();
            setTimeout(() => openExit(item), 300);
          }}
        />
      ),
    });
  };

  return (
    <>
      <DebugRow
        debugInfo={debugInfo}
        testID="hmis-direct-programs-copy-debug-info"
        label="programs debug info"
      />

      <View style={styles.header}>
        <TextBold size="sm">Programs</TextBold>
        <IconButton
          onPress={() =>
            showModalScreen({
              presentation: 'fullScreenModal',
              title: 'Enroll in a program',
              header: { closeLabel: 'Cancel' },
              renderContent: ({ close }) => (
                <ProgramFormModalHmis
                  clientHmisId={hmisClientId}
                  onClose={close}
                  onEnrolled={() => void refetch()}
                />
              ),
            })
          }
          variant="secondary"
          borderColor={Colors.WHITE}
          accessibilityLabel="enroll in a program"
          accessibilityHint="opens the program enrollment form"
          testID="hmis-programs-enroll"
        >
          <PlusIcon />
        </IconButton>
      </View>

      <FocusedInfiniteList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderResultsHeader={null}
        renderItem={(item) => <ProgramCard item={item} onPress={openDetails} />}
        loading={isFetching}
        error={isError}
        errorTitle={PROGRAMS_ERROR_TITLE}
        errorMessage={errorMessage}
        refreshing={isRefetching}
        onRefresh={refetch}
        hasMore={false}
        ListEmptyComponent={
          <HmisEmptyState
            icon={<FolderIcon size="2xl" color={Colors.PRIMARY} />}
            {...hmisEmptyProgramsCopy}
          />
        }
        style={{ paddingHorizontal: pagePaddingHorizontal }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xs,
  },
});
