import { Colors } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { FocusedInfiniteList } from '../../../../ui-components/InfiniteList/FocusedInfiniteList';
import { pagePaddingHorizontal } from '../../../../static';
import { DebugRow } from '../../../components';
import { useClientProgramsHmisDirect } from '../../../hooks';
import { ProgramCard } from './components';

const PROGRAMS_ERROR_TITLE = 'HMIS programs failed';

type TProps = {
  hmisClientId: string;
};

/**
 * Programs tab for the hmisDirect demo — Clarity's client program enrollments
 * as plain read-only cards in Clarity's default ordering (newest start date
 * first). Not paginated yet: fetches the first page only.
 */
export function ClientProgramsViewHmisDirect(props: TProps) {
  const { hmisClientId } = props;

  const { data, debugInfo, error, isFetching, isError, isRefetching, refetch } =
    useClientProgramsHmisDirect(hmisClientId);

  const items = data?.items ?? [];
  const errorMessage = error instanceof Error ? error.message : undefined;

  return (
    <>
      <DebugRow
        debugInfo={debugInfo}
        testID="hmis-direct-programs-copy-debug-info"
        label="programs debug info"
      />

      <FocusedInfiniteList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderResultsHeader={null}
        renderItem={(item) => <ProgramCard item={item} />}
        loading={isFetching}
        error={isError}
        errorTitle={PROGRAMS_ERROR_TITLE}
        errorMessage={errorMessage}
        refreshing={isRefetching}
        onRefresh={refetch}
        hasMore={false}
        ListEmptyComponent={
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            No programs found.
          </TextRegular>
        }
        style={{ paddingHorizontal: pagePaddingHorizontal }}
      />
    </>
  );
}
