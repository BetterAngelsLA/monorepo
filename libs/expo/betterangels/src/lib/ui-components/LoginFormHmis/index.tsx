import { useMutation } from '@apollo/client/react';
import { useApiConfig } from '@monorepo/ba-platform';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { Button } from '@monorepo/expo/shared/ui-components';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useUser } from '../../hooks';
import { HmisSessionLinkDocument } from '../../hmisDirect/api/__generated__/HmisSessionLink.generated';
import { resolveHmisDirectBaseUrl } from '../../hmisDirect/api/resolveHmisDirectBaseUrl';
import { HmisWebViewLogin } from '../../hmisDirect/components/HmisWebViewLogin';

/**
 * HMIS sign-in.
 *
 * Clarity's own login page is rendered in a WebView (`HmisWebViewLogin`) rather
 * than reimplemented here. A native imitation of their form post kept being
 * rejected — a correct password, body and cookie still came back as the login
 * page — and it would break again on any change Clarity makes to sign-in.
 *
 * The WebView is only the credential exchange. The password goes to Clarity and
 * nowhere else; what we take back is the session cookie, which the backend
 * replays against Clarity before logging anyone in (`hmisSessionLink`).
 */
export default function LoginFormHmis() {
  const { apiUrl } = useApiConfig();
  const [linkHmisSession] = useMutation(HmisSessionLinkDocument);
  const { refetchUser } = useUser();
  const [webViewOpen, setWebViewOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  /** Trades the Clarity session the WebView established for a Django session. */
  const linkClaritySession = useCallback(async () => {
    const baseUrl = resolveHmisDirectBaseUrl(apiUrl);
    const cookies = await CookieManager.getCookieHeader(baseUrl);
    const { data, error } = await linkHmisSession({ variables: { cookies } });

    const res = data?.hmisSessionLink;

    if (error || res?.__typename !== 'HmisLoginSuccess') {
      // Never surface server text: a bad password and an unlinked account must
      // look the same to the person trying to sign in.
      console.error('[hmisSessionLink]', error ?? res);
      throw new Error('Sorry, login failed.');
    }

    await refetchUser();
  }, [apiUrl, linkHmisSession, refetchUser]);

  return (
    <View style={styles.container}>
      <Text style={styles.intro}>
        Sign in with your HMIS account to continue.
      </Text>

      {!!errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

      <Button
        mt="md"
        height="lg"
        borderRadius={50}
        size="full"
        variant="primary"
        accessibilityHint="Opens the HMIS sign-in page"
        title="Sign in to HMIS"
        onPress={() => {
          setErrorMsg('');
          setWebViewOpen(true);
        }}
        testID="hmis-signin"
      />

      <HmisWebViewLogin
        visible={webViewOpen}
        baseUrl={resolveHmisDirectBaseUrl(apiUrl)}
        onClose={() => setWebViewOpen(false)}
        onSignedIn={async () => {
          setWebViewOpen(false);
          try {
            await linkClaritySession();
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
  intro: {
    color: Colors.NEUTRAL_DARK,
    textAlign: 'center',
    marginBottom: Spacings.sm,
  },
  error: { color: Colors.ERROR, marginTop: 10 },
});
