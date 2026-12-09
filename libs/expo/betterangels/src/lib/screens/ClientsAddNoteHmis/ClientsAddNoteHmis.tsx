import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  SearchBar,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { ElementType, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useClientSearchResultsHmis } from '../../hmisDirect/hooks';
import { pagePaddingHorizontal } from '../../static';
import { FocusedInfiniteList } from '../../ui-components/InfiniteList/FocusedInfiniteList';
import { noteCreateRouteHmis } from './noteCreateRouteHmis';
import {
  ClientCardHmis,
  Header,
  HorizontalContainer,
} from '../../ui-components';

/**
 * Pick the client a new HMIS note is for.
 *
 * Searches Clarity directly, like `ClientsScreenHmis` — the client list
 * cannot come from our database any more: we only keep a link row per client,
 * so names and ages live in Clarity alone. The card's `id` is the Clarity id,
 * which is what the note mutation links on.
 */
export function ClientsAddNoteHmis({ Logo }: { Logo: ElementType }) {
  const [search, setSearch] = useState('');

  const {
    clients,
    total,
    hasMore,
    loadMore,
    isFetching,
    isFetchingNextPage,
    isRefetching,
    isError,
    error,
    refetch,
  } = useClientSearchResultsHmis(search);

  const handleClientPress = useCallback((hmisId?: string | null) => {
    const route = noteCreateRouteHmis(hmisId);

    if (route) {
      router.navigate(route);
    }
  }, []);

  const errorMessage = error instanceof Error ? error.message : undefined;

  return (
    <View style={styles.container}>
      <Header title="Clients" Logo={Logo} />

      <View style={styles.content}>
        <HorizontalContainer>
          <TextBold mb="sm" size="lg">
            Who is this note for?
          </TextBold>

          <SearchBar
            value={search}
            placeholder="Search by name"
            testID="add-note-client-search-input"
            autoCapitalize="none"
            onChange={(text) => setSearch(text)}
            onClear={() => setSearch('')}
            style={{ marginBottom: Spacings.xs }}
          />
        </HorizontalContainer>

        <FocusedInfiniteList
          modelName="client"
          data={clients}
          keyExtractor={(client) => client.id}
          scrollResetKey={search.trim()}
          totalItems={total}
          renderItem={(client) => (
            <ClientCardHmis
              client={client}
              onPress={() => handleClientPress(client.id)}
            />
          )}
          loading={isFetching && !isFetchingNextPage}
          loadingMore={isFetchingNextPage}
          error={isError}
          errorTitle="HMIS clients failed"
          errorMessage={errorMessage}
          refreshing={isRefetching}
          onRefresh={refetch}
          hasMore={hasMore}
          loadMore={loadMore}
          ListEmptyComponent={
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              No clients found.
            </TextRegular>
          }
          style={{ paddingHorizontal: pagePaddingHorizontal }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
  },
  content: {
    flex: 1,
    marginTop: Spacings.sm,
  },
});
