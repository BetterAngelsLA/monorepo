import { Colors } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  Tabs,
  TextBold,
} from '@monorepo/expo/shared/ui-components';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useClientProfileTabView } from '../../analytics';
import { useSnackbar } from '../../hooks';
import { ClientProfileSectionEnum } from '../../screenRouting';
import { MainContainer, UploadProgressBar } from '../../ui-components';
import {
  CLIENT_HMIS_TABS,
  CLIENT_HMIS_TAB_LABELS,
  isClientHmisTab,
  TClientHmisTab,
} from './clientHmisTab';
import { ErrorHmisDirect } from '../../hmisDirect/api';
import { useClientProfileHmis } from '../../hmisDirect/hooks';
import { ClientProfileHeaderHmis } from './ClientProfileHeaderHmis';
import { renderTabComponent } from './tabs/utils/renderTabComponent';

type TProps = {
  id: string;
  arrivedFrom?: string;
  openCard?: ClientProfileSectionEnum | null;
};

export function ClientHmis(props: TProps) {
  const { id, arrivedFrom, openCard } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const { activeTab } = useLocalSearchParams<{ activeTab?: string }>();
  // Resolve a deep-linked tab before the first render: the tab view is
  // recorded on mount, so landing on Profile first would report the wrong tab
  // and flash its header.
  const [currentTab, setCurrentTab] = useState<TClientHmisTab>(() =>
    isClientHmisTab(activeTab) ? activeTab : CLIENT_HMIS_TABS[0],
  );

  useEffect(() => {
    if (isClientHmisTab(activeTab)) {
      setCurrentTab(activeTab);
    }
  }, [activeTab]);

  useClientProfileTabView(currentTab, id);

  // The client is Clarity's: one read, adapted into the shape the tabs render.
  const { client, isLoading: loading, error } = useClientProfileHmis(id);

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

  if (!client) {
    return null;
  }

  const showHeader = currentTab === CLIENT_HMIS_TABS[0];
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
        <UploadProgressBar />
        {showHeader && <ClientProfileHeaderHmis client={client} />}

        <Tabs
          tabs={CLIENT_HMIS_TABS}
          selectedTab={currentTab}
          onTabPress={setCurrentTab}
          getLabel={(tab) => {
            return CLIENT_HMIS_TAB_LABELS[tab as TClientHmisTab];
          }}
        />

        {renderTabComponent(currentTab, { client, openCard })}
      </MainContainer>
    </>
  );
}
