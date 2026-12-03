import { Colors } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { FocusedInfiniteList } from '../../../../ui-components/InfiniteList/FocusedInfiniteList';
import { pagePaddingHorizontal } from '../../../../static';
import { DebugRow } from '../../../components';
import { useClientHistoryHmisDirect } from '../../../hooks';
import { HistoryCard } from './components';

const HISTORY_ERROR_TITLE = 'HMIS history failed';

type TProps = {
  hmisClientId: string;
};

/**
 * History tab for the hmisDirect demo — Clarity's client history entries
 * (demographic / service / program) as plain read-only cards in Clarity's
 * default ordering. Not paginated yet: fetches the first page only.
 */
export function ClientHistoryViewHmisDirect(props: TProps) {
  const { hmisClientId } = props;

  const { data, debugInfo, error, isFetching, isError, isRefetching, refetch } =
    useClientHistoryHmisDirect(hmisClientId);

  const items = data?.items ?? [];
  const errorMessage = error instanceof Error ? error.message : undefined;

  return (
    <>
      <DebugRow
        debugInfo={debugInfo}
        testID="hmis-direct-history-copy-debug-info"
        label="history debug info"
      />

      <FocusedInfiniteList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderResultsHeader={null}
        renderItem={(item) => <HistoryCard item={item} />}
        loading={isFetching}
        error={isError}
        errorTitle={HISTORY_ERROR_TITLE}
        errorMessage={errorMessage}
        refreshing={isRefetching}
        onRefresh={refetch}
        hasMore={false}
        ListEmptyComponent={
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            No history found.
          </TextRegular>
        }
        style={{ paddingHorizontal: pagePaddingHorizontal }}
      />
    </>
  );
}
