import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  SearchBar,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { ElementType, useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
<<<<<<< HEAD
import { clientSearchItemToHmisClientProfileType } from '../../hmisDirect/adapters';
import { useSearchClientsHmis } from '../../hmisDirect/hooks';
=======
import { clientSearchItemToHmisClientProfileType } from '../../hmisDirect/adapters';
import { useSearchClientsHmis } from '../../hmisDirect/hooks';
>>>>>>> 0e45aa7d (refactor(hmis): finish the Hmis naming on the files this branch adds)
import { pagePaddingHorizontal } from '../../static';
import { noteCreateRouteHmis } from './noteCreateRouteHmis';
import {
  ClientCardHmis,
  Header,
  HorizontalContainer,
} from '../../ui-components';

/**
 * Pick the client a new HMIS note is for.
 *
 * Searches Clarity directly, like `ClientsScreenHmisDirect` — the client list
 * cannot come from our database any more: we only keep a link row per client,
 * so names and ages live in Clarity alone. The card's `id` is the Clarity id,
 * which is what the note mutation links on.
 */
export function ClientsAddNoteHmis({ Logo }: { Logo: ElementType }) {
  const [search, setSearch] = useState('');

  const { data, error, isFetching, isError, isSuccess } =
<<<<<<< HEAD
    useSearchClientsHmis(search);
=======
    useSearchClientsHmis(search);
>>>>>>> 0e45aa7d (refactor(hmis): finish the Hmis naming on the files this branch adds)

  const clients = useMemo(
    () => (data?.items ?? []).map(clientSearchItemToHmisClientProfileType),
    [data],
  );

  const handleClientPress = useCallback((hmisId?: string | null) => {
    const route = noteCreateRouteHmis(hmisId);

    if (route) {
      router.navigate(route);
    }
  }, []);

  // The search is disabled under two characters, so an empty result before
  // then is not an answer — say nothing rather than "no clients found".
  const hasSearched = isFetching || isSuccess || isError;
  const isEmpty =
    hasSearched && !isFetching && !isError && clients.length === 0;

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

        <ScrollView
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        >
          {!hasSearched && (
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              Type at least 2 characters to search HMIS clients.
            </TextRegular>
          )}

          {isFetching && (
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              Searching HMIS clients…
            </TextRegular>
          )}

          {isError && (
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              {error instanceof Error
                ? error.message
                : 'Sorry, something went wrong loading clients.'}
            </TextRegular>
          )}

          {isEmpty && (
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              No clients found.
            </TextRegular>
          )}

          {clients.map((client) => (
            <ClientCardHmis
              key={client.id}
              client={client}
              onPress={() => handleClientPress(client.id)}
            />
          ))}
        </ScrollView>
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
  list: {
    paddingHorizontal: pagePaddingHorizontal,
    paddingBottom: Spacings.lg,
    gap: Spacings.xs,
  },
});
