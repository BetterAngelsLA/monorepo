import { Platform } from 'react-native';

/**
 * The marker PostHog's native session-replay SDKs read from a view's
 * accessibility label. It opts the view and everything below it out of text
 * and image masking.
 *
 * Keep this token in one place: both the icon package and the UI component
 * package have to emit exactly the same thing.
 */
export const REPLAY_UNMASK_TOKEN = 'ph-no-mask';

/**
 * Props for an existing native view, such as an SVG icon root, that should be
 * readable in session replay without adding a layout wrapper.
 *
 * The token only matches an explicitly assigned accessibility label/identifier
 * (iOS) or tag/content description (Android), never text that UIKit or Android
 * derives from the view's content. Record copy containing the same characters
 * therefore cannot opt itself in.
 *
 * Web has no native session replay in this app, and React Native Web would
 * turn the label into a real `aria-label` that changes the accessible name.
 * Read the platform at call time so the wrapper and the icon marker cannot
 * disagree if the platform changes after this module was imported.
 */
export function getReplayUnmaskProps() {
  if (Platform.OS === 'web') {
    return {};
  }

  return {
    accessibilityLabel: REPLAY_UNMASK_TOKEN,
    accessible: false,
    importantForAccessibility: 'no' as const,
  };
}
