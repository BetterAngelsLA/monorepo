import { ClockIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { FocusedInfiniteList } from '../../../../ui-components/InfiniteList/FocusedInfiniteList';
import { pagePaddingHorizontal } from '../../../../static';
import { DebugRow } from '../../../../hmisDirect/components';
import { useClientHistoryHmis } from '../../../../hmisDirect/hooks';
import { HmisEmptyState } from '../../HmisEmptyState';
import { hmisEmptyHistoryCopy } from '../../hmisEmptyCopy';
import { HistoryCard } from './components';

const HISTORY_ERROR_TITLE = 'HMIS history failed';

type TProps = {
  hmisClientId: string;
};

/**
 * History tab — Clarity's client history entries
 * (demographic / service / program) as plain read-only cards in Clarity's
 * default ordering. Not paginated yet: fetches the first page only.
 */
export function ClientHistoryViewHmis(props: TProps) {
  const { hmisClientId } = props;

  const { data, debugInfo, error, isFetching, isError, isRefetching, refetch } =
    useClientHistoryHmis(hmisClientId);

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
          <HmisEmptyState
            icon={<ClockIcon size="2xl" color={Colors.PRIMARY} />}
            {...hmisEmptyHistoryCopy}
          />
        }
        style={{
          paddingHorizontal: pagePaddingHorizontal,
          paddingTop: Spacings.sm,
        }}
      />
    </>
  );
}
