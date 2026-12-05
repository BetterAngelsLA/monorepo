import { Colors } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  Tabs,
  TextBold,
} from '@monorepo/expo/shared/ui-components';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useClientProfileTabView } from '../../analytics';
import { useSnackbar } from '../../hooks';
import { ClientProfileSectionEnum } from '../../screenRouting';
import { MainContainer } from '../../ui-components';
import {
  ClientViewTabEnum,
  isClientViewTabEnum,
} from '../Client/clientViewTab';
import { clientDetailToHmisClientProfileType } from '../../hmisDirect/adapters';
import { ErrorHmisDirect } from '../../hmisDirect/api';
import { useClientHmis } from '../../hmisDirect/hooks';
import { ClientProfileHeaderHmis } from './ClientProfileHeaderHmis';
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
  const [currentTab, setCurrentTab] = useState<ClientViewTabEnum>(() =>
    isClientViewTabEnum(activeTab) ? activeTab : ClientViewTabEnum.Profile,
  );

  useEffect(() => {
    if (isClientViewTabEnum(activeTab)) {
      setCurrentTab(activeTab);
    }
  }, [activeTab]);

  useClientProfileTabView(currentTab, id);

  // The client is Clarity's: one read, adapted into the shape the tabs render.
  const {
    data: clientDetail,
    isLoading: loading,
    error,
  } = useClientHmis(id);

  const client = useMemo(
    () =>
      clientDetail
        ? clientDetailToHmisClientProfileType(clientDetail)
        : undefined,
    [clientDetail],
  );

  // Note: useEffect for showSnackbar and router to avid
  // render side effects (it can sometimes break)
  useEffect(() => {
    if (!error) {
      return;
    }

    const hasClientNotFoundError =
      error instanceof ErrorHmisDirect && error.status === 404;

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
    // The REST error carries the response body, which names the client.
    console.error('[ClientHMIS] client read failed', {
      clientId: id,
      status: error instanceof ErrorHmisDirect ? error.status : undefined,
      name: error instanceof Error ? error.name : 'unknown',
    });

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
