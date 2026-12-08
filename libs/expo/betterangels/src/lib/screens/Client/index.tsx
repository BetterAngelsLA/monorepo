import { useActiveOrg } from '@monorepo/ba-platform';
import { ReferralPermissions } from '@monorepo/ba-platform/permissions';
import { Colors } from '@monorepo/expo/shared/static';
import {
  Loading,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useFeatureFlagActive } from '@monorepo/react/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Activity,
  ComponentType,
  ReactElement,
  useEffect,
  useState,
} from 'react';
import { Pressable, View } from 'react-native';
import { useClientProfileTabView } from '../../analytics';
import { ClientProfileSectionEnum } from '../../screenRouting';
import { HeaderSlot } from '../../navigation';
import { FeatureFlags } from '../../static';
import { MainContainer, UploadProgressBar } from '../../ui-components';
import { ClientHeader } from './ClientHeader';
import { ClientNavMenu } from './ClientNavMenu';
import ClientProfileView from './ClientProfile';
import { FindShelterButton } from './ClientProfile/FindShelterButton';
import ClientTabs, { resolveClientTab } from './ClientTabs';
import { ClientViewTabEnum } from './clientViewTab';
import { shouldShowShelterAction } from './shouldShowShelterAction';
import Docs from './Docs';
import Interactions from './Interactions';
import { InteractionLocations } from './Locations';
import { ReferralsTab } from './Referrals/ReferralsTab';
import { TasksTab } from './Tasks';

import { useQuery } from '@apollo/client/react';
import {
  ClientProfileDocument,
  ClientProfileQuery,
} from './__generated__/Client.generated';

type TabComponentProps = {
  client?: ClientProfileQuery;
};

const tabComponents: Record<
  ClientViewTabEnum,
  ComponentType<TabComponentProps>
> = {
  [ClientViewTabEnum.Profile]: () => null, // handled specially below
  [ClientViewTabEnum.Docs]: Docs as ComponentType<TabComponentProps>,
  [ClientViewTabEnum.Interactions]:
    Interactions as ComponentType<TabComponentProps>,
  [ClientViewTabEnum.Locations]: ({ client }) => (
    <InteractionLocations clientProfileId={client?.clientProfile.id} />
  ),
  [ClientViewTabEnum.Tasks]: TasksTab as ComponentType<TabComponentProps>,
  [ClientViewTabEnum.Referrals]:
    ReferralsTab as ComponentType<TabComponentProps>,
};

const getTabComponent = (
  key: ClientViewTabEnum,
  client: ClientProfileQuery | undefined,
  openCard?: ClientProfileSectionEnum,
): ReactElement | null => {
  if (key === ClientViewTabEnum.Profile) {
    return <ClientProfileView client={client} openCard={openCard} />;
  }

  const Component = tabComponents[key];

  if (!Component) {
    return null;
  }

  return <Component client={client} />;
};

export default function Client({
  id: clientProfileId,
  arrivedFrom,
  openCard,
}: {
  id: string;
  arrivedFrom?: string;
  openCard?: ClientProfileSectionEnum;
}) {
  const { data, loading, error } = useQuery<ClientProfileQuery>(
    ClientProfileDocument,
    {
      variables: { id: clientProfileId },
      fetchPolicy: 'cache-and-network',
    },
  );

  const router = useRouter();
  const { newTab } = useLocalSearchParams<{ newTab?: ClientViewTabEnum }>();
  const referralsEnabled = useFeatureFlagActive(FeatureFlags.REFERRALS);
  // Off by default: the shelter pill is hidden on the profile until the handoff
  // is enabled for the account.
  const shelterActionEnabled = useFeatureFlagActive(
    FeatureFlags.CLIENT_FIND_SHELTER_BUTTON,
  );
  const { hasPermission } = useActiveOrg();
  const canViewReferrals =
    referralsEnabled && hasPermission(ReferralPermissions.View);

  // Resolve the landing tab before the first render, so the tab event reports
  // the tab a deep link asked for rather than landing on Profile and changing
  // in an effect.
  const [tab, setTab] = useState<ClientViewTabEnum>(
    () =>
      resolveClientTab(newTab, canViewReferrals) ?? ClientViewTabEnum.Profile,
  );

  useEffect(() => {
    const requestedTab = resolveClientTab(newTab, canViewReferrals);
    if (requestedTab) setTab(requestedTab);
  }, [newTab, canViewReferrals]);

  // A stale or deep-linked Referrals tab must not render the referral screen
  // once either gate closes (flag or the active org's capability); derive the
  // active tab so no frame shows it.
  const activeTab =
    resolveClientTab(tab, canViewReferrals) ?? ClientViewTabEnum.Profile;

  useClientProfileTabView(activeTab, clientProfileId);

  if (loading) {
    return (
      <View
        testID="client-screen-loading"
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
        }}
      >
        <Loading size="large" />
      </View>
    );
  }

  if (error) {
    throw new Error(`Something went wrong. Please try again. ${error}`);
  }

  // Referral work changed the header/navbar layout; keep the pre-referral look
  // while the flag is off so production users see no change. With the flag, the
  // header shows on all tabs except Locations (the map keeps full height,
  // DEV-1737) and the client's name appears exactly once — rich header when
  // shown, otherwise in the navbar (per wireframe, navbar reads "Client").
  const showHeader = referralsEnabled
    ? activeTab !== ClientViewTabEnum.Locations
    : activeTab === ClientViewTabEnum.Profile;
  const clientName =
    data?.clientProfile.firstName || data?.clientProfile.lastName
      ? `${data?.clientProfile.firstName ?? ''} ${
          data?.clientProfile.lastName ?? ''
        }`.trim()
      : 'Client';
  const screenTitle = referralsEnabled && showHeader ? 'Client' : clientName;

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
          headerLeft: () => (
            <HeaderSlot side="left">
              <Pressable
                accessibilityRole="button"
                accessible
                accessibilityHint="goes to previous screen"
                onPress={() => router.dismissTo(arrivedFrom || '/')}
                testID="client-screen-back-btn"
              >
                <TextRegular color={Colors.WHITE}>Back</TextRegular>
              </Pressable>
            </HeaderSlot>
          ),
          headerRight: () => (
            <HeaderSlot side="right">
              <ClientNavMenu
                clientProfileId={clientProfileId}
                onDeleted={() => {
                  router.dismissTo(arrivedFrom || '/');
                }}
              />
            </HeaderSlot>
          ),
        }}
      />
      <MainContainer
        testId="client-screen"
        pt={0}
        pb={0}
        bg={Colors.NEUTRAL_EXTRA_LIGHT}
        px={0}
      >
        {/* Hidden rather than unmounted: a fresh image element means the browser
            lays out and decodes the profile photo again. */}
        <Activity mode={showHeader ? 'visible' : 'hidden'}>
          <ClientHeader
            client={data?.clientProfile}
            // Profile only, and only while `ffClientFindShelterButton` is on:
            // with the referrals flag this header also shows on Interactions,
            // Tasks and Docs, where a shelter action is noise.
            action={
              shouldShowShelterAction(activeTab, shelterActionEnabled) ? (
                <FindShelterButton />
              ) : undefined
            }
          />
        </Activity>
        <UploadProgressBar />
        <ClientTabs selectedTab={activeTab} setTab={setTab} />
        {getTabComponent(activeTab, data, openCard)}
      </MainContainer>
    </>
  );
}
