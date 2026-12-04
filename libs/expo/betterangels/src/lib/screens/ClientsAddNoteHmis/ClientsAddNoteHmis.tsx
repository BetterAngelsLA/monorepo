import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  SearchBar,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useMutation } from '@apollo/client/react';
import { router } from 'expo-router';
import { ElementType, useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { clientSearchItemToHmisClientProfileType } from '../../hmisDirect/adapters';
import { useSearchClientsHmis } from '../../hmisDirect/hooks';
import { pagePaddingHorizontal } from '../../static';
import { CreateClientProfileHmisDocument } from '../CreateClientProfileHmis/__generated__/createClientHmis.generated';
import { ClientCardHmis, Header, HorizontalContainer } from '../../ui-components';
import { noteCreateRouteHmis } from './noteCreateRouteHmis';

/**
 * Pick the client a new HMIS note is for.
 *
 * Searches Clarity directly, like `ClientsScreenHmis` — the client list cannot
 * come from our database: we only keep a link row per client, so names and
 * ages live in Clarity alone.
 *
 * The note mutation links on the local row, so a press links the Clarity client
 * first (idempotent) and then opens the note screen with both ids.
 */
export function ClientsAddNoteHmis({ Logo }: { Logo: ElementType }) {
  const [search, setSearch] = useState('');
  const [linkingClientId, setLinkingClientId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const { data, error, isFetching, isError, isSuccess } =
    useSearchClientsHmis(search);

  const clients = useMemo(
    () => (data?.items ?? []).map(clientSearchItemToHmisClientProfileType),
    [data]
  );

  const [createHmisClientProfile] = useMutation(
    CreateClientProfileHmisDocument,
    { errorPolicy: 'all' }
  );

  const handleClientPress = useCallback(
    async (hmisId: string, uniqueIdentifier?: string | null) => {
      if (linkingClientId) {
        return;
      }

      setLinkError(null);
      setLinkingClientId(hmisId);

      try {
        // Clarity answers with both ids, and the link is idempotent, so a
        // second press for the same client reuses the row.
        if (!uniqueIdentifier) {
          setLinkError('This client has no Clarity identifier.');

          return;
        }

        const { data: linked } = await createHmisClientProfile({
          variables: {
            data: { hmisId, uniqueIdentifier },
          },
        });

        const profile = linked?.createHmisClientProfile;

        if (!profile || !('id' in profile)) {
          setLinkError('Sorry, something went wrong linking this client.');

          return;
        }

        const route = noteCreateRouteHmis(profile.id, hmisId);

        if (route) {
          router.navigate(route);
        }
      } catch {
        setLinkError('Sorry, something went wrong linking this client.');
      } finally {
        setLinkingClientId(null);
      }
    },
    [createHmisClientProfile, linkingClientId]
  );

  // The search is disabled under two characters, so an empty result before
  // then is not an answer — say nothing rather than "no clients found".
  const hasSearched = isFetching || isSuccess || isError;
  const isEmpty = hasSearched && !isFetching && !isError && clients.length === 0;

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

          {!!linkError && (
            <TextRegular size="sm" color={Colors.ERROR}>
              {linkError}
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
              onPress={() =>
                handleClientPress(client.id, client.uniqueIdentifier)
              }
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
    gap: Spacings.xs,
    paddingHorizontal: pagePaddingHorizontal,
    paddingBottom: Spacings.xl,
  },
});
