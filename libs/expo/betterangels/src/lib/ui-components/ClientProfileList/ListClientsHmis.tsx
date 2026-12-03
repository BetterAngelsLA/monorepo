import { Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { ReactElement, useMemo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { HmisClientProfileType } from '../../apollo';
import { clientSearchItemToHmisClientProfileType } from '../../hmisDirect/adapters';
import { useSearchClientsHmisDirect } from '../../hmisDirect/hooks';
import { FocusedInfiniteList } from '../InfiniteList/FocusedInfiniteList';
import { DEFAULT_ITEM_GAP } from './constants';

const MIN_SEARCH_LENGTH = 2;

type TProps = {
  renderItem: (client: HmisClientProfileType) => ReactElement | null;
  style?: StyleProp<ViewStyle>;
  itemGap?: number;
  search?: string;
};

/**
 * Search results for HMIS clients.
 *
 * There is no "all clients" list to page through any more: the clients live in
 * Clarity and its search endpoint is term-gated and capped, so this is a
 * search-results list rather than an infinite one. Empty and one-character
 * terms render the prompt instead of a request, because Clarity rejects them.
 */
export function ListClientsHmis(props: TProps) {
  const { renderItem, search = '', style, itemGap = DEFAULT_ITEM_GAP } = props;

  const { data, isLoading, isFetching, error, refetch } =
    useSearchClientsHmisDirect(search);

  const clients = useMemo(
    () => (data?.items ?? []).map(clientSearchItemToHmisClientProfileType),
    [data],
  );

  if (search.trim().length < MIN_SEARCH_LENGTH) {
    return (
      <View style={[styles.container, style]}>
        <TextRegular>Search by name to find a client.</TextRegular>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <FocusedInfiniteList<HmisClientProfileType>
        modelName="client"
        scrollResetKey={search}
        data={clients}
        keyExtractor={(item) => item.id}
        totalItems={clients.length}
        renderItem={renderItem}
        itemGap={itemGap}
        loading={isLoading}
        hasMore={false}
        onRefresh={refetch}
        refreshing={isFetching}
        error={Boolean(error)}
        errorTitle="HMIS search failed"
        errorMessage="Please try again."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Spacings.xs,
  },
});
