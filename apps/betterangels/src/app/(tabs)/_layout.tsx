import {
  ConsentModal,
  MainPlusModal,
  useUser,
} from '@monorepo/expo/betterangels';
import {
  NoteIcon,
  PlusIcon,
  TaskListIcon,
  UsersLineIcon,
  UsersSolidIcon,
} from '@monorepo/expo/shared/icons';
import { Colors } from '@monorepo/expo/shared/static';
import { Loading, TextRegular } from '@monorepo/expo/shared/ui-components';
import { Redirect, Tabs, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ColorValue, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { privacyPolicyUrl, termsOfServiceUrl } from '../../../config';

interface TabIconProps {
  focused: boolean;
  color: ColorValue;
  Icon: React.ComponentType<{ color: string }>;
  InactiveIcon: React.ComponentType<{ color: string }>;
  label: string;
}

const TabIcon = ({
  focused,
  color,
  Icon,
  InactiveIcon,
  label,
}: TabIconProps): React.ReactElement => (
  <View style={styles.tabIconContainer}>
    {focused ? (
      <Icon color={color as string} />
    ) : (
      <InactiveIcon color={color as string} />
    )}
    <TextRegular color={color as string} size="xs" style={styles.labelText}>
      {label}
    </TextRegular>
  </View>
);

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [tosModalIsOpen, setTosModalIsOpen] = useState(false);
  const router = useRouter();
  const { user, isLoading } = useUser();
  // Same gate as `useSessionWatch`: the HMIS shell and its screens
  // only make sense for sessions authenticated via HMIS — a BA-credential
  // login keeps the regular tabs.
  const isHmisUser = user?.isHmisUser === true;

  useEffect(() => {
    if (!user) return;

    const needsAgreements =
      user.hasAcceptedTos === false || user.hasAcceptedPrivacyPolicy === false;

    const shouldOpenTosModal =
      needsAgreements ||
      (user.hasAcceptedTos === true &&
        user.hasAcceptedPrivacyPolicy === true &&
        (!user.firstName || !user.lastName));

    if (shouldOpenTosModal) {
      setTosModalIsOpen(true);
    }
  }, [user]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Loading size="large" />
      </View>
    );
  }

  if (!user) return <Redirect href="/auth" />;

  // Logging in is always allowed; landing in the app requires at least one
  // effective permission in one of the user's organizations. Backend
  // predicates remain the authority for every query and mutation. The flag is
  // computed from the raw backend list, so a permission the FE enum has not
  // generated yet cannot lock the user out.
  if (!user.organizations.length || !user.hasAnyPermission) {
    return <Redirect href="/welcome" />;
  }

  const screenOptions = {
    tabBarShowLabel: false,
    tabBarActiveTintColor: Colors.PRIMARY_EXTRA_DARK,
    tabBarInactiveTintColor: Colors.NEUTRAL_DARK,
    tabBarStyle: [styles.tabBar, { height: 70 + insets.bottom }],
    // `height` already includes the home-indicator inset, so without this the
    // 70pt of item content sits at the top of a 104pt bar and the inset reads
    // as dead space under the labels. Half the inset on each side centres the
    // content in the bar, matching web where the inset is 0. The add button is
    // positioned independently and is unaffected.
    tabBarItemStyle: [
      styles.tabBarItem,
      { paddingVertical: 15 + insets.bottom / 2 },
    ],
    // Every tab screen renders the in-app `Header` itself (logo + title +
    // menu). Leaving the navigator's header on stacked an empty 64pt bar above
    // it — 64pt of dead dark space on web, where there is no status bar to
    // fill. The in-app header now owns the status-bar inset instead.
    headerShown: false,
  };

  return (
    <>
      <Tabs screenOptions={screenOptions}>
        <Tabs.Screen
          name="index"
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              router.navigate({
                pathname: '/',
                params: { title: '', select: 'false' },
              });
            },
          }}
          options={{
            title: '',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                focused={focused}
                color={color}
                Icon={UsersSolidIcon}
                InactiveIcon={UsersLineIcon}
                label={isHmisUser ? 'HMIS Clients' : 'Clients'}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="hmis-tasks"
          options={{
            // HMIS users get a second global destination so the two tabs sit
            // either side of the centered add button. BetterAngels uses its
            // existing Tasks stack instead.
            href: isHmisUser ? undefined : null,
            title: '',
            tabBarAccessibilityLabel: 'Tasks',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                focused={focused}
                color={color}
                Icon={TaskListIcon}
                InactiveIcon={TaskListIcon}
                label="Tasks"
              />
            ),
          }}
        />

        <Tabs.Screen
          name="interactions"
          options={{
            // A cross-client note list cannot be read from Clarity, whose
            // notes endpoint is per client, and our table no longer holds note
            // content. HMIS users work from a client's own Interactions tab.
            href: user?.isHmisUser ? null : undefined,
            title: '',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                focused={focused}
                color={color}
                Icon={NoteIcon}
                InactiveIcon={NoteIcon}
                label={user?.isHmisUser ? 'Notes' : 'Interactions'}
              />
            ),
          }}
        />
      </Tabs>

      {/*
        Deliberately not a tab: as a `Tabs.Screen` it depended on cancelling the
        tab press, which web cannot do — the tab bar wraps every tab in an <a>, so
        the navigation won and landed on an empty screen. A plain Pressable never
        participates in navigation on either platform.

        `pointerEvents` is load-bearing: without `box-none` this wrapper swallows
        every tap in its square, so the ring around the button eats presses meant
        for the tab bar underneath.

        It has to come from the `StyleSheet.create` entry, not the inline style
        beside it: react-native-web polyfills `box-none` only in the atomic
        compiler, while the inline path drops the value and leaves it `auto`.
      */}
      {/* The add button is available in HMIS mode too: 'Add client' opens the
          Clarity-backed create screen, and 'Add note' the Clarity client
          picker. It used to be hidden because both were read-only. */}
      <View style={[styles.plusButtonOverlay, { bottom: insets.bottom + 24 }]}>
        <Pressable
          testID="main-plus-tab-btn"
          accessibilityRole="button"
          accessibilityLabel="Add"
          accessibilityHint="Opening homepage main modal"
          onPress={() => setIsModalVisible(true)}
          style={({ pressed }) => [
            styles.plusButton,
            pressed && styles.plusButtonPressed,
          ]}
        >
          <PlusIcon color={Colors.WHITE} />
        </Pressable>
      </View>

      <MainPlusModal
        closeModal={() => setIsModalVisible(false)}
        isModalVisible={isModalVisible}
      />
      <ConsentModal
        user={user}
        isModalVisible={tosModalIsOpen}
        closeModal={() => setTosModalIsOpen(false)}
        privacyPolicyUrl={privacyPolicyUrl}
        termsOfServiceUrl={termsOfServiceUrl}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    borderTopWidth: 0,
  },
  tabBarItem: {
    paddingVertical: 15,
  },
  tabIconContainer: {
    alignItems: 'center',
    minWidth: 80,
    justifyContent: 'center',
  },
  labelText: {
    textAlign: 'center',
  },
  /**
   * The "add" button, floated over the tab bar. Absolute rather than a tab slot,
   * because it is not a destination — see the comment at its render site.
   */
  plusButtonOverlay: {
    position: 'absolute',
    left: '50%',
    marginLeft: -40,
    height: 80,
    width: 80,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.WHITE,
    // See the note above the element: `box-none` only works from here.
    pointerEvents: 'box-none',
  },
  plusButton: {
    height: 66,
    width: 66,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.PRIMARY,
  },
  plusButtonPressed: {
    backgroundColor: Colors.PRIMARY_DARK,
    height: 64,
    width: 64,
  },
});
