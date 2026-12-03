import { useMutation } from '@apollo/client/react';
import { useApiConfig } from '@monorepo/ba-platform';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  BasicInput,
  Button,
  Loading,
} from '@monorepo/expo/shared/ui-components';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { stripEnvironmentTag } from '@monorepo/react/shared';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useEmailEnvironment, useUser } from '../../hooks';
import { useRememberedEmail } from '../../hooks/useRememberEmail/useRememberEmail';
import { loginHmisDirect } from '../../hmisDirect/api/loginHmisDirect';
import { HmisWebViewLogin } from '../../hmisDirect/components/HmisWebViewLogin';
import { resolveHmisDirectBaseUrl } from '../../hmisDirect/api/resolveHmisDirectBaseUrl';
import { HmisSessionLinkDocument } from '../../hmisDirect/api/__generated__/HmisSessionLink.generated';

/**
 * HMIS sign-in.
 *
 * Two steps, and the HMIS password only takes part in the first:
 *
 * 1. The device authenticates against Clarity directly (`loginHmisDirect`), so
 *    the password is never sent to the BetterAngels backend.
 * 2. The resulting Clarity session cookie is exchanged for a Django session
 *    (`hmisSessionLink`), which replays it against Clarity to confirm the
 *    identity before logging anyone in.
 */
export default function LoginFormHmis() {
  const {
    email,
    setEmail,
    rememberMe,
    setRememberMe,
    persistOnSuccessfulSignIn,
  } = useRememberedEmail('hmis.email');

  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [webViewOpen, setWebViewOpen] = useState(false);

  const { apiUrl } = useApiConfig();
  const [linkHmisSession] = useMutation(HmisSessionLinkDocument);
  const { refetchUser } = useUser();

  const { isValidEmail } = useEmailEnvironment(email);

  /** Trades whatever Clarity session the device holds for a Django session. */
  const linkClaritySession = useCallback(
    async (signInEmail: string) => {
      const baseUrl = resolveHmisDirectBaseUrl(apiUrl);
      const cookies = await CookieManager.getCookieHeader(baseUrl);
      const { data, error } = await linkHmisSession({ variables: { cookies } });

      const res = data?.hmisSessionLink;

      if (error || res?.__typename !== 'HmisLoginSuccess') {
        // Never surface server text: a bad password and an unlinked account
        // must look the same to the person trying to sign in.
        console.error('[hmisSessionLink]', error ?? res);
        throw new Error('Sorry, login failed.');
      }

      await refetchUser();
      await persistOnSuccessfulSignIn(signInEmail);
    },
    [apiUrl, linkHmisSession, refetchUser, persistOnSuccessfulSignIn],
  );

  const onSubmit = useCallback(async () => {
    if (!email.trim() || !password.trim()) {
      setErrorMsg('Enter your HMIS email and password.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      const cleanedEmail = stripEnvironmentTag(email.toLowerCase().trim());
      const baseUrl = resolveHmisDirectBaseUrl(apiUrl);

      // 1. Sign in to Clarity from the device. The password goes only to HMIS.
      await loginHmisDirect({ baseUrl, email: cleanedEmail, password });

      // 2. Trade the Clarity session for a Django session.
      await linkClaritySession(email);
    } catch (e) {
      console.error(e);
      setErrorMsg(e instanceof Error ? e.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }, [email, password, apiUrl, linkClaritySession]);

  return (
    <View style={styles.container}>
      <BasicInput
        label="HMIS Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholder="you@example.com"
        borderRadius={50}
        height={44}
        mb="sm"
        testID="hmis-email"
      />

      <BasicInput
        label="Password"
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        placeholder="Password"
        borderRadius={50}
        height={44}
        mb="xs"
        testID="hmis-password"
      />

      {!!errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

      <Button
        mt="md"
        height="lg"
        borderRadius={50}
        size="full"
        variant="primary"
        accessibilityHint="Sign in with your HMIS email and password"
        title="Sign In"
        icon={submitting ? <Loading size="small" color="white" /> : undefined}
        onPress={onSubmit}
        disabled={submitting || !isValidEmail || !password}
        testID="hmis-submit"
      />

      <Pressable
        style={({ pressed }) => [
          styles.webViewRow,
          pressed && { opacity: 0.7 },
        ]}
        onPress={() => setWebViewOpen(true)}
        accessibilityRole="button"
        accessibilityHint="Sign in on the HMIS sign-in page"
      >
        <Text style={styles.webViewLabel}>Sign in on the HMIS page</Text>
      </Pressable>

      <Pressable
        style={({ pressed }) => [
          styles.rememberRow,
          pressed && { opacity: 0.7 },
        ]}
        onPress={() => setRememberMe((prev) => !prev)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: rememberMe }}
        hitSlop={8}
      >
        <View
          style={[styles.checkboxBox, rememberMe && styles.checkboxBoxChecked]}
        >
          {rememberMe && <Text style={styles.checkboxTick}>✓</Text>}
        </View>

        <Text style={styles.rememberLabel}>Remember me</Text>
      </Pressable>

      <HmisWebViewLogin
        visible={webViewOpen}
        baseUrl={resolveHmisDirectBaseUrl(apiUrl)}
        onClose={() => setWebViewOpen(false)}
        onSignedIn={async () => {
          setWebViewOpen(false);
          try {
            await linkClaritySession(email);
          } catch (e) {
            console.error(e);
            setErrorMsg(e instanceof Error ? e.message : 'Login failed');
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%' },

  error: { color: Colors.ERROR, marginTop: 10 },

  webViewRow: { alignSelf: 'center', marginTop: 16 },
  webViewLabel: { color: Colors.PRIMARY_EXTRA_DARK, textDecorationLine: 'underline' },

  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 45,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },

  checkboxBox: {
    width: Spacings.sm,
    height: Spacings.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radiuses.xxxs,
    borderColor: Colors.NEUTRAL_LIGHT,
  },

  checkboxBoxChecked: {
    borderColor: Colors.PRIMARY_EXTRA_DARK,
    backgroundColor: Colors.PRIMARY_EXTRA_DARK,
  },

  checkboxTick: {
    color: Colors.WHITE,
    position: 'absolute',
  },

  rememberLabel: {
    marginLeft: 12,
    fontSize: 14.5,
    color: Colors.PRIMARY_EXTRA_DARK,
    // A `useFonts` key, not the bare family name; see FontLoader.
    fontFamily: 'Poppins-Regular',
  },
});
