import { useQuery } from '@apollo/client/react';
import { API_ERROR_CODES } from '@monorepo/expo/shared/clients';
import { Colors } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  Tabs,
  TextBold,
} from '@monorepo/expo/shared/ui-components';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { hasGqlCombinedApiError } from '../../apollo';
import { useClientProfileTabView } from '../../analytics';
import { useSnackbar } from '../../hooks';
import { ClientProfileSectionEnum } from '../../screenRouting';
import { MainContainer } from '../../ui-components';
import {
  ClientViewTabEnum,
  isClientViewTabEnum,
} from '../Client/clientViewTab';
import { ClientProfileHeaderHmis } from './ClientProfileHeaderHmis';
import { ClientProfileHmisDocument } from './__generated__/getClientHmis.generated';
import { renderTabComponent } from './tabs/utils/renderTabComponent';

const tabsHmis: ClientViewTabEnum[] = [
  ClientViewTabEnum.Profile,
  ClientViewTabEnum.Docs,
  ClientViewTabEnum.Interactions,
  ClientViewTabEnum.Locations,
  ClientViewTabEnum.Tasks,
];

const tabLabelsHmis: Record<ClientViewTabEnum, string> = {
  [ClientViewTabEnum.Profile]: ClientViewTabEnum.Profile,
  [ClientViewTabEnum.Docs]: 'Files',
  [ClientViewTabEnum.Interactions]: 'Notes',
  [ClientViewTabEnum.Locations]: ClientViewTabEnum.Locations,
  [ClientViewTabEnum.Tasks]: ClientViewTabEnum.Tasks,
  [ClientViewTabEnum.Referrals]: ClientViewTabEnum.Referrals,
};

type TProps = {
  id: string;
  arrivedFrom?: string;
  openCard?: ClientProfileSectionEnum | null;
};

export function ClientHmis(props: TProps) {
  const { id, arrivedFrom, openCard } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const { activeTab } = useLocalSearchParams<{
    activeTab?: ClientViewTabEnum;
  }>();
  const [currentTab, setCurrentTab] = useState(ClientViewTabEnum.Profile);

  useEffect(() => {
    if (isClientViewTabEnum(activeTab)) {
      setCurrentTab(activeTab);
    }
  }, [activeTab]);

  // As on the BetterAngels client screen, the initial landing is the screen
  // visit; only tabs the worker subsequently chooses are recorded.
  useClientProfileTabView(currentTab);

  const { data, loading, error } = useQuery(ClientProfileHmisDocument, {
    variables: { id },
  });

  const client = data?.hmisClientProfile;

  // Note: useEffect for showSnackbar and router to avid
  // render side effects (it can sometimes break)
  useEffect(() => {
    if (!error) {
      return;
    }

    const hasClientNotFoundError = hasGqlCombinedApiError(
      API_ERROR_CODES.NOT_FOUND,
      error,
    );

    const message = hasClientNotFoundError
      ? 'Sorry, this client profile is no longer available.'
      : 'Sorry, something went wrong.';

    showSnackbar({
      message,
      type: 'error',
    });

    router.dismissTo(arrivedFrom || '/');
  }, [error, router, showSnackbar, arrivedFrom]);

  if (loading) {
    return <LoadingView />;
  }

  if (error) {
    console.error(`[ClientHMIS] error for client id [${id}]:`, error);

    return null;
  }

  if (client?.__typename !== 'HmisClientProfileType') {
    return null;
  }

  const showHeader = currentTab === ClientViewTabEnum.Profile;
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
        {showHeader && <ClientProfileHeaderHmis client={client} />}

        <Tabs
          tabs={tabsHmis}
          selectedTab={currentTab}
          onTabPress={setCurrentTab}
          getLabel={(tab) => {
            return tabLabelsHmis[tab];
          }}
        />

        {renderTabComponent(currentTab, { client, openCard })}
      </MainContainer>
    </>
  );
}
