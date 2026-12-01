import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors } from '@monorepo/expo/shared/static';
import { IconButton } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { ReactNode, useCallback } from 'react';
import { Pressable, StyleSheet, ViewStyle } from 'react-native';
import {
  AnalyticsEvent,
  InteractionCreationSource,
  InteractionOriginScreen,
  captureAnalytics,
  isFlowId,
} from '../../analytics';
import { createFlowId } from '../../analytics/flowId';
import { useUserTeamPreference } from '../../state';

type TProps = {
  clientProfileId: string;
  children?: ReactNode;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /**
   * The surface offering the control.
   *
   * Required, not optional: it is what reaches `interaction_created`, so a
   * control without it creates an interaction no funnel can see. A required
   * prop puts that on the compiler rather than on review.
   */
  source: InteractionCreationSource;
  /** Already started by an earlier step, e.g. the blue-plus add sheet. */
  flowId?: string;
  /** Only for the blue-plus journey. */
  originScreen?: InteractionOriginScreen;
  /**
   * `start` begins the journey; `client_selected` is the blue-plus picker's
   * second step and must not look like a second start.
   */
  stage?: 'start' | 'client_selected';
  /**
   * Runs after the selection is recorded and before the form opens.
   *
   * The blue-plus picker uses it to retire the id it was opened with, so a
   * second pick starts a journey of its own instead of reusing one that already
   * completed. It must run before the navigation: `router.setParams` targets
   * the focused route, and after the push that is the interaction form, where
   * the id is still needed.
   */
  onSelect?: () => void;
};

export function CreateClientInteractionBtn(props: TProps) {
  const {
    clientProfileId,
    children,
    disabled,
    style,
    accessibilityLabel = 'create an interaction',
    accessibilityHint = 'create new interaction',
    source,
    flowId,
    originScreen,
    stage = 'start',
    onSelect,
  } = props;

  const router = useRouter();
  const [teamPreference] = useUserTeamPreference();

  const handleNavigateToNewNote = useCallback(() => {
    const params: Record<string, string> = {
      clientProfileId,
    };

    if (teamPreference) {
      params.teamId = teamPreference;
    }

    // A route param can be hand-edited on web; only ever send an id this app
    // generated. The blue-plus path supplies one, the direct paths create it.
    const resolvedFlowId = isFlowId(flowId) ? flowId : createFlowId();

    captureAnalytics(
      stage === 'client_selected'
        ? AnalyticsEvent.InteractionClientSelected
        : AnalyticsEvent.InteractionCreationStarted,
      {
        source,
        flow_id: resolvedFlowId,
        ...(originScreen ? { origin_screen: originScreen } : {}),
      },
    );

    params.interactionFlowId = resolvedFlowId;
    params.interactionSource = source;
    if (originScreen) {
      params.interactionOriginScreen = originScreen;
    }

    onSelect?.();

    router.navigate({
      pathname: '/note/create',
      params,
    });
  }, [
    clientProfileId,
    teamPreference,
    router,
    source,
    flowId,
    originScreen,
    stage,
    onSelect,
  ]);

  const isDisabled = !!disabled;

  if (children) {
    return (
      <Pressable
        style={[style, isDisabled && styles.buttonDisabled]}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={handleNavigateToNewNote}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <IconButton
      testID="create-interaction-btn"
      disabled={isDisabled}
      variant="secondary"
      borderColor={Colors.WHITE}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={handleNavigateToNewNote}
    >
      <PlusIcon />
    </IconButton>
  );
}

const styles = StyleSheet.create({
  buttonDisabled: {
    opacity: 0.6,
  },
});
