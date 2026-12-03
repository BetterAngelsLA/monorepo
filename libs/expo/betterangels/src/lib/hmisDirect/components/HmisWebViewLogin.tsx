import { useApiConfig } from '@monorepo/ba-platform';
import { MODERN_BROWSER_USER_AGENT } from '@monorepo/expo/shared/clients';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { useRef } from 'react';

import { resolveHmisDirectBaseUrl } from '../api/resolveHmisDirectBaseUrl';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

type TProps = {
  visible: boolean;
  /** Clarity web host; resolved from the BA environment when omitted. */
  baseUrl?: string;
  onClose: () => void;
  /** Called once, after Clarity has established a session. */
  onSignedIn: () => void;
};

/**
 * Clarity's own login page, rendered as-is.
 *
 * This replaces reimplementing their form post. That imitation kept breaking —
 * a correct password, body and cookie still came back as the login page, while
 * the same browser flow succeeded — and it would break again on any change
 * Clarity makes to their sign-in (extra fields, MFA, a different redirect).
 *
 * The WebView is only ever the credential exchange: the user signs in, we detect
 * the session, and the caller reads the cookies and trades them for a
 * BetterAngels session. It never becomes the app's UI.
 *
 * `sharedCookiesEnabled` is what makes that possible: on iOS a WKWebView keeps
 * its own cookie store, separate from the one `CookieManager` reads, and without
 * it the session would be invisible to us.
 */
export function HmisWebViewLogin({
  visible,
  baseUrl,
  onClose,
  onSignedIn,
}: TProps) {
  const signedIn = useRef(false);
  const { apiUrl } = useApiConfig();
  const clarityBaseUrl = baseUrl ?? resolveHmisDirectBaseUrl(apiUrl);

  const handleNavigationChange = (navigation: WebViewNavigation) => {
    // Clarity lands on `/horizon/...` once the session is established; before
    // that every page stays on /login.
    if (navigation.url.includes('/horizon') && !signedIn.current) {
      signedIn.current = true;
      onSignedIn();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Sign in to HMIS</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close HMIS sign in"
            accessibilityHint="Closes the HMIS sign-in page"
            onPress={onClose}
            hitSlop={Spacings.xs}
          >
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>

        <WebView
          source={{ uri: `${clarityBaseUrl}/login` }}
          // Clarity serves an "unsupported browser" page to a WKWebView agent;
          // this is the same browser string the native requests send.
          userAgent={MODERN_BROWSER_USER_AGENT}
          // Sync WKWebView's cookies into the store `CookieManager` reads.
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          incognito={false}
          onNavigationStateChange={handleNavigationChange}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={Colors.PRIMARY_EXTRA_DARK} />
            </View>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.WHITE,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.NEUTRAL_LIGHT,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.PRIMARY_EXTRA_DARK,
  },
  close: {
    fontSize: 16,
    color: Colors.PRIMARY_EXTRA_DARK,
    borderRadius: Radiuses.xs,
  },
  loading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
