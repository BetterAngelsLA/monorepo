import {
  AuthContainer,
  endReferralDraftSession,
  HmisWebViewLogin,
  useClearLocalSession,
  useLinkHmisSession,
} from '@monorepo/expo/betterangels';
import { Colors } from '@monorepo/expo/shared/static';
import { Button } from '@monorepo/expo/shared/ui-components';
import * as Application from 'expo-application';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Logo from './assets/images/logo.svg';

const SHARED_BUTTON_PROPS = {
  size: 'full',
  borderRadius: 50,
  borderWidth: 0,
} as const;

export default function Auth() {
  const router = useRouter();
  const clearLocalSession = useClearLocalSession();
  const linkHmisSession = useLinkHmisSession();
  const [hmisModalOpen, setHmisModalOpen] = useState(false);
  const [hmisError, setHmisError] = useState('');
  const nativeVersion = Application.nativeApplicationVersion;
  const otaId = Updates.updateId;
  const otaVersion = otaId ? otaId.slice(0, 7) : 'N/A';

  // Clear local user data when landing on this screen — also covers sessions
  // that ended without a sign-out (expired session, 401 redirect, app restart).
  useEffect(() => {
    // Expired/401 sessions bypass useSignOut. Wipe the unowned legacy draft and
    // revoke loaded scoped draft callbacks before async cleanup. Scoped disk
    // records can only be reopened by their authenticated account/environment.
    endReferralDraftSession();
    // Keep Auth0's device-trust cookie: this screen also runs on every cold
    // start, and wiping it made Clarity ask for an MFA code on each launch.
    void clearLocalSession({ keepDeviceTrust: true });
  }, [clearLocalSession]);

  return (
    <AuthContainer header={<Logo width={216} height={33} />}>
      <View style={styles.buttonStack} testID="landing-screen">
        <Text style={styles.heading}>Choose an account:</Text>

        <Button
          {...SHARED_BUTTON_PROPS}
          accessibilityHint="Opens Better Angels login"
          onPress={() =>
            router.navigate({
              pathname: '/sign-in',
              params: { provider: 'ba' },
            })
          }
          testID="better-angels-login"
          title="Better Angels"
          variant="primaryDark"
        />

        <Button
          {...SHARED_BUTTON_PROPS}
          accessibilityHint="Opens HMIS login for service providers"
          onPress={() => {
            setHmisError('');
            setHmisModalOpen(true);
          }}
          testID="hmis-login-button"
          title="HMIS"
          variant="secondary"
        />

        {!!hmisError && <Text style={styles.error}>{hmisError}</Text>}

        {/* Signs in on Clarity's own page, without leaving this screen. */}
        <HmisWebViewLogin
          visible={hmisModalOpen}
          onClose={() => setHmisModalOpen(false)}
          onSignedIn={async () => {
            setHmisModalOpen(false);
            try {
              await linkHmisSession();
              // The session is live now; nothing else moves us off this screen.
              router.replace('/');
            } catch (e) {
              setHmisError(e instanceof Error ? e.message : 'Login failed');
            }
          }}
        />

        <View style={styles.versionContainer}>
          <Text style={styles.appVersion}>App version: {nativeVersion}</Text>
          <Text style={styles.appVersion}>OTA version: {otaVersion}</Text>
        </View>
      </View>
    </AuthContainer>
  );
}

const styles = StyleSheet.create({
  error: { color: Colors.ERROR, marginTop: 8, textAlign: 'center' },
  buttonStack: {
    gap: 16,
    width: '100%',
  },
  heading: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
    textAlign: 'center',
    color: Colors.WHITE,
  },
  versionContainer: {
    alignItems: 'center',
    marginTop: 8,
  },
  appVersion: {
    fontSize: 12,
    lineHeight: 20,
    color: Colors.WHITE,
  },
});
