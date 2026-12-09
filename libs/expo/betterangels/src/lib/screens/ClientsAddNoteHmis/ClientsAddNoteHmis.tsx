import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { TextBold } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { ElementType, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { HmisClientSearchList } from '../../hmisDirect/components/HmisClientSearchList';
import { noteCreateRouteHmis } from './noteCreateRouteHmis';
import { Header, HorizontalContainer } from '../../ui-components';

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

  const handleClientPress = useCallback((hmisId?: string | null) => {
    const route = noteCreateRouteHmis(hmisId);

    if (route) {
      router.navigate(route);
    }
  }, []);

  return (
    <View style={styles.container}>
      <Header title="Clients" Logo={Logo} />

      <View style={styles.content}>
        <HmisClientSearchList
          search={search}
          onSearchChange={setSearch}
          onClear={() => setSearch('')}
          onClientPress={handleClientPress}
          placeholder="Search by name"
          searchTestID="add-note-client-search-input"
          errorTitle="HMIS clients failed"
          header={
            <HorizontalContainer>
              <TextBold mb="sm" size="lg">
                Who is this note for?
              </TextBold>
            </HorizontalContainer>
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
