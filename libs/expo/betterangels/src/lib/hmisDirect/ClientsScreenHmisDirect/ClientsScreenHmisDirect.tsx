import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { SearchBar, TextRegular } from '@monorepo/expo/shared/ui-components';
import { FocusedInfiniteList } from '../../ui-components/InfiniteList/FocusedInfiniteList';
import { useRouter } from 'expo-router';
import { ElementType, useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSignOut } from '../../hooks';
import { pagePaddingHorizontal } from '../../static';
import {
  ClientCardHmis,
  Header,
  HorizontalContainer,
} from '../../ui-components';
import { clientSearchItemToHmisClientProfileType } from '../adapters';
import { isAuthErrorHmisDirect } from '../api';
import { DebugRow } from '../components';
import { HmisDirectSessionWatcher } from '../HmisDirectSessionWatcher';
import { useSearchClientsHmisDirect } from '../hooks';
import { ClientsScreenHmisDirectError } from './ClientsScreenHmisDirectError';

const SEARCH_ERROR_TITLE = 'HMIS search failed';

/**
 * Entry screen for the HMIS prod feature (experimental).
 *
 * Rendered by the clients tab when `FeatureFlags.HMIS_DIRECT_DEMO` is active.
 * Feature-private: nothing else under `lib/hmisDirect` is exported publicly.
 *
 * Searches clients directly against HMIS (`/api1/clients/long`) via
 * `useSearchClientsHmisDirect`; tapping a result opens the feature's own
 * read-only `ClientHmisDirect` detail screen. With `HMIS_DIRECT_DEMO_DEBUG_MODE` on, a
 * "Debug Info" row offers the request URL, status, and auth context for
 * copy/paste — the raw response body is included only for failures, since
 * successful search responses contain client data. Auth failures (401/403)
 * additionally offer a "Log in again" action that signs out cleanly so the
 * user can re-authenticate. The screen also mounts `HmisDirectSessionWatcher`,
 * which proactively checks the HMIS session whenever the app returns to the
 * foreground while the feature is live.
 */

export function ClientsScreenHmisDirect({ Logo }: { Logo: ElementType }) {
  const [search, setSearch] = useState('');

  const router = useRouter();

  const { signOut } = useSignOut();

  const {
    data,
    debugInfo,
    error,
    isFetching,
    isError,
    isRefetching,
    isSuccess,
    refetch,
  } = useSearchClientsHmisDirect(search);

  const errorMessage = error instanceof Error ? error.message : undefined;
  const isAuthError = isAuthErrorHmisDirect(error);

  const clients = useMemo(
    () => (data?.items ?? []).map(clientSearchItemToHmisClientProfileType),
    [data],
  );

  const handleClientPress = useCallback(
    (id: string) => {
      router.navigate({
        pathname: `/hmis-direct-client/${id}`,
        params: { arrivedFrom: '/' },
      });
    },
    [router],
  );

  const hasSearched = isFetching || isSuccess || isError;

  return (
    <View style={styles.container} testID="hmis-direct-clients-screen">
      {/* Force-signs out if the HMIS session dies while the feature is mounted. */}
      <HmisDirectSessionWatcher />
      <Header title="HMIS Clients" Logo={Logo} />

      <View style={styles.content}>
        <HorizontalContainer>
          <SearchBar
            value={search}
            placeholder="Search name, HMIS ID"
            testID="hmis-direct-clients-search-input"
            autoCapitalize="none"
            onChange={(text) => setSearch(text)}
            onClear={() => setSearch('')}
            style={{ marginBottom: Spacings.xs }}
          />
        </HorizontalContainer>

        <DebugRow debugInfo={debugInfo} label="client search debug info" />

        {!hasSearched && (
          <View style={styles.searchHint}>
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              Type at least 2 characters to search HMIS clients.
            </TextRegular>
          </View>
        )}

        {hasSearched && (
          <FocusedInfiniteList
            modelName="client"
            data={clients}
            keyExtractor={(client) => client.id}
            scrollResetKey={search.trim()}
            totalItems={data?._meta?.total_count ?? clients.length}
            renderResultsHeader={clients.length > 0 ? undefined : null}
            renderItem={(client) => (
              <ClientCardHmis
                client={client}
                onPress={() => handleClientPress(client.id)}
              />
            )}
            loading={isFetching}
            error={isError}
            errorTitle={SEARCH_ERROR_TITLE}
            errorMessage={errorMessage}
            ErrorViewComponent={
              isAuthError ? (
                <ClientsScreenHmisDirectError
                  title={SEARCH_ERROR_TITLE}
                  bodyText={errorMessage}
                  onLogInAgain={signOut}
                />
              ) : null
            }
            refreshing={isRefetching}
            onRefresh={refetch}
            hasMore={false}
            ListEmptyComponent={
              <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
                No clients found.
              </TextRegular>
            }
            style={{ paddingHorizontal: pagePaddingHorizontal }}
          />
        )}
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
  searchHint: {
    paddingHorizontal: pagePaddingHorizontal,
  },
});
