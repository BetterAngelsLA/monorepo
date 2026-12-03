import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { Button } from '@monorepo/expo/shared/ui-components';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HmisWebViewLogin } from '../../hmisDirect/components/HmisWebViewLogin';
import { useLinkHmisSession } from '../../hmisDirect/hooks';

/**
 * HMIS sign-in.
 *
 * Clarity's own login page runs in a WebView rather than a reimplementation of
 * their form post, so any change they make to sign-in (extra fields, MFA, a
 * different redirect) keeps working. The password goes to Clarity and nowhere
 * else; what comes back is the session cookie, which `useLinkHmisSession`
 * trades for a Django session.
 */
export default function LoginFormHmis() {
  const linkHmisSession = useLinkHmisSession();
  const [webViewOpen, setWebViewOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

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
        onClose={() => setWebViewOpen(false)}
        onSignedIn={async () => {
          setWebViewOpen(false);
          try {
            await linkHmisSession();
          } catch (e) {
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
