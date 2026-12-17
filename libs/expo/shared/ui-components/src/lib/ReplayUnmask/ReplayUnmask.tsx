import { getReplayUnmaskProps } from '@monorepo/expo/shared/static';
import { ReactNode } from 'react';
import { Platform, View, ViewProps } from 'react-native';

type TProps = ViewProps & { children: ReactNode };

/**
 * Reveals a subtree to PostHog session replay.
 *
 * The SDK masks every text node by default (`maskAllTextInputs`), which is what
 * keeps client names, notes and the rest of a recorded screen out of a replay.
 * A `ph-no-mask` marker opts one subtree out of that default, so a screen can
 * still be read in a recording. It is the counterpart to `ReplayMask`.
 *
 * Only wrap text that is known to be safe — a fixed screen title or a static
 * label. Unmasking wins over everything below it, including a nested
 * `ReplayMask` and the SDK's own heuristics for inputs, so a wrapper must never
 * contain record content or a form value.
 *
 * The marker rides on `accessibilityLabel` because that is the one prop the
 * native SDKs read (`posthog-ios` 3.71+, `posthog-android` 3.33+). It is kept
 * out of the accessibility tree the way `PostHogMaskView` keeps its own marker
 * out: TalkBack skips this wrapper, and VoiceOver still reaches the text.
 */
export function ReplayUnmask({ children, ...viewProps }: TProps) {
  // The web build records no replay (`disable_session_recording` in
  // `client.web.ts`), and react-native-web turns the label into a real
  // `aria-label` — which would become the wrapper's accessible name and
  // replace the text it holds. Keep the box, drop the marker.
  if (Platform.OS === 'web') {
    return <View {...viewProps}>{children}</View>;
  }

  return (
    // A machine token for PostHog, not a label for assistive tech: the wrapper
    // is kept out of the accessibility tree just below.
    // eslint-disable-next-line react-native-a11y/has-accessibility-hint
    <View {...viewProps} {...getReplayUnmaskProps()} collapsable={false}>
      {children}
    </View>
  );
}
