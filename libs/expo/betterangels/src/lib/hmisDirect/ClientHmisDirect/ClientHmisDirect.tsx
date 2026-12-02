import { Colors } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  Tabs,
  TextBold,
} from '@monorepo/expo/shared/ui-components';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useSnackbar } from '../../hooks';
import { ClientProfileHeaderHmis } from '../../screens/ClientHmis/ClientProfileHeaderHmis';
import { MainContainer } from '../../ui-components';
import { clientDetailToHmisClientProfileType } from '../adapters';
import { ErrorHmisDirect } from '../api';
import { DebugRow } from '../components';
import { useClientHmisDirect } from '../hooks';
import {
  ClientHistoryViewHmisDirect,
  ClientProfileViewHmisDirect,
  ClientProgramsViewHmisDirect,
} from './tabs';

// Feature-local tabs: the shared `ClientViewTabEnum` renders through
// exhaustive maps in the GraphQL client screens and has no equivalents for
// prod-only tabs like History.
enum ClientHmisDirectTabEnum {
  Profile = 'Profile',
  History = 'History',
  Programs = 'Programs',
}

// Profile + History + Programs — more prod tabs land here as their data
// sources are built.
const tabsHmisDirect: ClientHmisDirectTabEnum[] = [
  ClientHmisDirectTabEnum.Profile,
  ClientHmisDirectTabEnum.History,
  ClientHmisDirectTabEnum.Programs,
];

type TProps = {
  id: string;
  arrivedFrom?: string;
};

/**
 * Detail screen for the HMIS prod feature (experimental).
 *
 * Reads the client straight from Clarity (`useClientHmisDirect`) instead of the
 * BA GraphQL backend, so the profile is read-only: edit routes and the photo
 * uploader are GraphQL-backed and stay off. With
 * `HMIS_DIRECT_DEMO_DEBUG_MODE` on, a "Debug Info" row offers the request URL,
 * status, and raw response for copy/paste.
 *
 * Feature-private: rendered by the `hmis-direct-client/[id]` route, which only
 * the hmisDirect demo flow navigates to.
 */
export function ClientHmisDirect(props: TProps) {
  const { id: hmisClientId, arrivedFrom } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();

  const {
    data: detail,
    debugInfo,
    isLoading,
    error,
  } = useClientHmisDirect(hmisClientId);

  const [currentTab, setCurrentTab] = useState(ClientHmisDirectTabEnum.Profile);

  // Note: useEffect for showSnackbar and router to avoid render side effects
  // (same pattern as ClientHmis).
  useEffect(() => {
    if (!error) {
      return;
    }

    const isClientNotFound =
      error instanceof ErrorHmisDirect && error.status === 404;

    const message = isClientNotFound
      ? 'Sorry, this client profile is no longer available.'
      : 'Sorry, something went wrong.';

    showSnackbar({ message, type: 'error' });
    router.dismissTo(arrivedFrom || '/');
  }, [error, router, showSnackbar, arrivedFrom]);

  if (isLoading) {
    return <LoadingView />;
  }

  if (error) {
    console.error(
      `[ClientHmisDirect] error for client id [${hmisClientId}]:`,
      error,
    );

    return null;
  }

  if (!detail) {
    return null;
  }

  const client = clientDetailToHmisClientProfileType(detail);

  const screenTitle =
    client.firstName || client.lastName
      ? `${client.firstName ?? ''} ${client.lastName ?? ''}`.trim()
      : 'Client';

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <TextBold
              color={Colors.WHITE}
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{ maxWidth: 200 }}
            >
              {screenTitle}
            </TextBold>
          ),
        }}
      />
      <MainContainer pt={0} pb={0} bg={Colors.NEUTRAL_EXTRA_LIGHT} px={0}>
        <ClientProfileHeaderHmis client={client} allowPhotoUpload={false} />

        <Tabs
          tabs={tabsHmisDirect}
          selectedTab={currentTab}
          onTabPress={setCurrentTab}
        />

        {currentTab === ClientHmisDirectTabEnum.Profile && (
          <>
            <DebugRow
              debugInfo={debugInfo}
              testID="hmis-direct-client-copy-debug-info"
              label="client debug info"
            />

            <ClientProfileViewHmisDirect client={client} />
          </>
        )}

        {currentTab === ClientHmisDirectTabEnum.History && (
          <ClientHistoryViewHmisDirect hmisClientId={hmisClientId} />
        )}

        {currentTab === ClientHmisDirectTabEnum.Programs && (
          <ClientProgramsViewHmisDirect hmisClientId={hmisClientId} />
        )}
      </MainContainer>
    </>
  );
}
