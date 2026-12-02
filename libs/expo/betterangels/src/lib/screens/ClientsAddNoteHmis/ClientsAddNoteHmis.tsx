import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { SearchBar, TextBold } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { ElementType, useCallback, useState } from 'react';
<<<<<<< HEAD
import { ScrollView, StyleSheet, View } from 'react-native';
import { useClientSearchResultsHmis } from '../../hmisDirect/hooks';
=======
import { StyleSheet, View } from 'react-native';
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
import { pagePaddingHorizontal } from '../../static';
import { noteCreateRouteHmis } from './noteCreateRouteHmis';
import {
  ClientCardHmis,
  Header,
  HorizontalContainer,
<<<<<<< HEAD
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

  const { clients, isFetching, isError, isEmpty, hasSearched } =
    useClientSearchResultsHmis(search);

  const handleClientPress = useCallback((hmisId?: string | null) => {
    const route = noteCreateRouteHmis(hmisId);

    if (route) {
      router.navigate(route);
    }
  }, []);
=======
  ListClientsHmis,
} from '../../ui-components';
import { ClientProfilesHmisQuery } from '../../ui-components/ClientProfileList/__generated__/ListClientsHmis.generated';

type TClientProfileHmis =
  ClientProfilesHmisQuery['hmisClientProfiles']['results'][number];

export function ClientsAddNoteHmis({ Logo }: { Logo: ElementType }) {
  const [search, setSearch] = useState('');

  const handleClientPress = useCallback(
    (id: string, hmisId?: string | null, uniqueIdentifier?: string | null) => {
      const route = noteCreateRouteHmis(id, hmisId, uniqueIdentifier);

      if (route) {
        router.navigate(route);
      }
    },
    [],
  );

  const renderClientItemHmis = useCallback(
    (client: TClientProfileHmis) => {
      const { id, hmisId, uniqueIdentifier } = client;

      if (!id) {
        return null;
      }

      return (
        <ClientCardHmis
          client={client}
          onPress={() => handleClientPress(id, hmisId, uniqueIdentifier)}
        />
      );
    },
    [handleClientPress],
  );
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)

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
<<<<<<< HEAD
            testID="add-note-client-search-input"
            autoCapitalize="none"
            onChange={(text) => setSearch(text)}
            onClear={() => setSearch('')}
=======
            onChange={(text) => {
              setSearch(text);
            }}
            onClear={() => {
              setSearch('');
            }}
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
            style={{ marginBottom: Spacings.xs }}
          />
        </HorizontalContainer>

<<<<<<< HEAD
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
              Sorry, something went wrong loading clients.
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
=======
        <ListClientsHmis
          filters={{ search }}
          renderItem={renderClientItemHmis}
          style={{ paddingHorizontal: pagePaddingHorizontal }}
        />
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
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
<<<<<<< HEAD
  list: {
    paddingHorizontal: pagePaddingHorizontal,
    paddingBottom: Spacings.lg,
    gap: Spacings.xs,
  },
=======
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
});
