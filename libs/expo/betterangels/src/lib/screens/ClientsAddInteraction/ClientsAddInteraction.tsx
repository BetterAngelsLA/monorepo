import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { SearchBar, TextBold } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { ElementType, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  InteractionCreationSource,
  InteractionOriginScreen,
  isFlowId,
} from '../../analytics';
import {
  ClientCard,
  ClientProfileList,
  CreateClientInteractionBtn,
  Header,
  HorizontalContainer,
} from '../../ui-components';

type TProps = {
  Logo: ElementType;
  /** Carried from the blue-plus row; absent on a direct link. */
  interactionFlowId?: string;
  interactionOriginScreen?: InteractionOriginScreen;
};

export function ClientsAddInteraction({
  Logo,
  interactionFlowId,
  interactionOriginScreen,
}: TProps) {
  const [search, setSearch] = useState('');

  // A hand-edited URL must not turn an arbitrary string into an event property.
  const flowId = isFlowId(interactionFlowId) ? interactionFlowId : undefined;

  /**
   * The picker owns the id it was opened with.
   *
   * Retiring it when a client is chosen — rather than on mount — is what stops
   * a second pick from reusing a journey that already completed, while keeping
   * the sheet's *first* pick modelled as `client_selected`. Clearing on mount
   * would turn that pick into a second `interaction_creation_started` and orphan
   * the one the add sheet sent. A re-pick has no id, so it opens a journey of
   * its own, which is the honest reading: the sheet's journey ended.
   */
  const consumeInteractionFlowId = useCallback(() => {
    router.setParams({ interactionFlowId: undefined });
  }, []);

  return (
    <View style={styles.container}>
      <Header title="Clients" Logo={Logo} />

      <View style={styles.content}>
        <HorizontalContainer>
          <TextBold mb="sm" size="lg">
            Who is this interaction for?
          </TextBold>

          <SearchBar
            value={search}
            placeholder="Search by name"
            onChange={(text) => {
              setSearch(text);
            }}
            onClear={() => {
              setSearch('');
            }}
            style={{ marginBottom: Spacings.xs }}
          />
        </HorizontalContainer>

        <ClientProfileList
          filters={{
            search,
          }}
          renderItem={(client) => (
            <CreateClientInteractionBtn
              clientProfileId={client.id}
              source={InteractionCreationSource.BluePlus}
              flowId={flowId}
              originScreen={
                interactionOriginScreen ?? InteractionOriginScreen.Clients
              }
              stage={flowId ? 'client_selected' : 'start'}
              onSelect={flowId ? consumeInteractionFlowId : undefined}
            >
              <ClientCard type="card" client={client} />
            </CreateClientInteractionBtn>
          )}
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
