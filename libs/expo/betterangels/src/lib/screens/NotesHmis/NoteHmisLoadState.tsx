import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { ReactElement } from 'react';
import { View } from 'react-native';
import { isAuthErrorHmisDirect } from '../../hmisDirect/api';
import { MainScrollContainer } from '../../ui-components';

type TProps = {
  error: unknown;
  isLoading: boolean;
  hasNote: boolean;
  /** The note loaded, but our saved attachments did not. */
  attachmentError?: boolean;
  onRelink: () => void;
  onRetry: () => void;
};

/**
 * The four states both note screens show before their content: an expired
 * Clarity session, loading, a failed load, and the note having gone away.
 *
 * Shared because the view and edit screens had a copy each, and the copies had
 * already drifted — the edit screen's retry was added later than the view's.
 * Returns `null` when there is a note to render.
 */
export function NoteHmisLoadState(props: TProps): ReactElement | null {
  const { error, isLoading, hasNote, attachmentError, onRelink, onRetry } =
    props;

  if (isAuthErrorHmisDirect(error)) {
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <TextBold size="sm">Your HMIS session has expired.</TextBold>
          <TextRegular size="sm">
            Sign in to HMIS again — this note lives in Clarity, not in this app.
          </TextRegular>
          <TextButton
            regular
            title="Sign in to HMIS"
            accessibilityHint="sign in to HMIS again"
            onPress={onRelink}
          />
        </View>
      </MainScrollContainer>
    );
  }

  if (isLoading) {
    return <LoadingView />;
  }

  if (attachmentError && hasNote) {
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <TextBold size="sm">We could not load this note's saved details.</TextBold>
          <TextRegular size="sm">
            The note is still in Clarity; its location, services and tasks did
            not load. Try again, or sign in to HMIS if your session expired.
          </TextRegular>
          <TextButton
            regular
            title="Try again"
            accessibilityHint="load the note and its saved details again"
            onPress={onRetry}
          />
          <TextButton
            regular
            title="Sign in to HMIS"
            accessibilityHint="sign in to HMIS again"
            onPress={onRelink}
          />
        </View>
      </MainScrollContainer>
    );
  }

  if (error || !hasNote) {
    // A note deleted in Clarity, a 500 or a dropped connection all land here;
    // rendering nothing would leave a blank screen with no way to retry.
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <TextBold size="sm">We could not load this note.</TextBold>
          <TextRegular size="sm">
            It may have been deleted in Clarity, or the connection dropped.
          </TextRegular>
          <TextButton
            regular
            title="Try again"
            accessibilityHint="load the note again"
            onPress={onRetry}
          />
        </View>
      </MainScrollContainer>
    );
  }

  return null;
}
