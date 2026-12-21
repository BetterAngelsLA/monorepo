import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { useRouter } from 'expo-router';
import { ElementType, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSignOut } from '../../hooks';
import { Header } from '../../ui-components';
import { clientDetailRouteHmis } from '../clientDetailRouteHmis';
import { HmisClientSearchList } from '../components/HmisClientSearchList';
import { HmisSessionWatcher } from '../HmisSessionWatcher';
import { ClientsScreenHmisError } from './ClientsScreenHmisError';

const SEARCH_ERROR_TITLE = 'HMIS search failed';

/**
 * Entry screen for the HMIS prod feature (experimental).
 *
 * Searches clients directly against HMIS (`/api1/clients/long`) through the
 * shared `HmisClientSearchList`; tapping a result opens the Clarity-backed
 * client screen at `/client/{id}`. Auth failures (401/403) offer a "Log in
 * again" action that signs out cleanly. The screen also mounts
 * `HmisSessionWatcher`, which proactively checks the HMIS session whenever the
 * app returns to the foreground while the feature is live.
 */
export function ClientsScreenHmis({ Logo }: { Logo: ElementType }) {
  const [search, setSearch] = useState('');
  const router = useRouter();
  const { signOut } = useSignOut();

  const handleClientPress = useCallback(
    (id: string) => {
      router.navigate({
        pathname: clientDetailRouteHmis(id),
        params: { arrivedFrom: '/' },
      });
    },
    [router],
  );

  return (
    <View style={styles.container} testID="hmis-direct-clients-screen">
      {/* Force-signs out if the HMIS session dies while the feature is mounted. */}
      <HmisSessionWatcher />
      <Header title="HMIS Clients" Logo={Logo} />

      <View style={styles.content}>
        <HmisClientSearchList
          search={search}
          onSearchChange={setSearch}
          onClear={() => setSearch('')}
          onClientPress={handleClientPress}
          placeholder="Search name, HMIS ID"
          searchTestID="hmis-direct-clients-search-input"
          errorTitle={SEARCH_ERROR_TITLE}
          showDebug
          renderError={({ error, isAuthError }) =>
            isAuthError ? (
              <ClientsScreenHmisError
                title={SEARCH_ERROR_TITLE}
                bodyText={error instanceof Error ? error.message : undefined}
                onLogInAgain={signOut}
              />
            ) : null
          }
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
