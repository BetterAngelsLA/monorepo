import { useEnvironment } from '@monorepo/ba-platform';
import { NotePermissions } from '@monorepo/ba-platform/permissions';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  RNKeyboardAwareScrollView,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useFeatureControls } from '@monorepo/react/shared';
import { Link, router } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useUser } from '../../hooks';

type AuthLayoutProps = {
  children: ReactNode;
  termsOfServiceUrl: string;
  privacyPolicyUrl: string;
};

export default function SignInContainer({
  children,
  termsOfServiceUrl,
  privacyPolicyUrl,
}: AuthLayoutProps) {
  const { user } = useUser();
  const { switchEnvironment, environment } = useEnvironment();
  const { refetchFeatureFlags } = useFeatureControls();

  // On mount, optionally switch env when unauthenticated.
  useEffect(() => {
    // Web builds are pinned to their API at build time (EXPO_PUBLIC_API_URL per
    // deployment), so this dev-client nudge is not just unnecessary — on a dev
    // or preview deployment it would silently repoint the app at production.
    if (Platform.OS === 'web') return;

    if (!user && environment !== 'production') {
      switchEnvironment('production');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On login, refetch flags and redirect.
  useEffect(() => {
    if (user) {
      refetchFeatureFlags();

      // Logged in: collapse the stack down to one screen.
      if (router.canGoBack?.()) {
        router.dismissAll?.();
      }
      const canAddNote =
        user.permissions.includes(NotePermissions.Add) ||
        user.organizations.some((org) =>
          org.permissions.includes(NotePermissions.Add),
        );
      router.replace(canAddNote ? '/' : '/welcome');
    }
    // refetchFeatureFlags is called only when user just became truthy (login).
    // Adding it to deps could cause spurious refetches if not memoized upstream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <RNKeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: Colors.WHITE }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: Spacings.sm,
        paddingBottom: Spacings.md,
      }}
      bottomOffset={50}
      extraKeyboardSpace={20}
      keyboardShouldPersistTaps="handled"
    >
      <View testID="sign-in-screen">
        <TextBold mb="xs" size="xl">
          Welcome!
        </TextBold>
        <TextRegular size="sm" mb="xl">
          Log in for Better Angels and start making a difference in the LA
          community.
        </TextRegular>
        {children}
        {termsOfServiceUrl && privacyPolicyUrl ? (
          <Text style={styles.legalWrapper}>
            <TextRegular
              textAlign="center"
              color={Colors.PRIMARY_EXTRA_DARK}
              size="xs"
            >
              By continuing, you agree to our{' '}
              <Link
                style={{ textDecorationLine: 'underline' }}
                href={termsOfServiceUrl}
              >
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link
                style={{ textDecorationLine: 'underline' }}
                href={privacyPolicyUrl}
              >
                Privacy Policy.
              </Link>
            </TextRegular>
          </Text>
        ) : null}
      </View>
    </RNKeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  legalWrapper: {
    maxWidth: 310,
    alignSelf: 'center',
    marginTop: 20,
    fontWeight: 400,
  },
});
