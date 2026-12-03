import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors } from '@monorepo/expo/shared/static';
import { IconButton } from '@monorepo/expo/shared/ui-components';
import { ReactNode, useCallback } from 'react';
import { Pressable, StyleSheet, ViewStyle } from 'react-native';
import {
  InteractionCreationSource,
  InteractionOriginScreen,
} from '../../analytics';
import { useUserTeamPreference } from '../../state';
import { openInteractionForm } from './openInteractionForm';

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
   * Runs after the event is recorded and before the navigation.
   *
   * The blue-plus picker uses it to retire the id it was opened with, so a
   * second pick starts a journey of its own instead of reusing one that already
   * completed. It must run before the navigation: `router.setParams` targets
   * the focused route, and after the push that is the interaction form, where
   * the id is still needed.
   */
  beforeAction?: () => void;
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
    beforeAction,
  } = props;

  const [teamPreference] = useUserTeamPreference();

  const handleNavigateToNewNote = useCallback(() => {
    openInteractionForm({
      clientProfileId,
      source,
      flowId,
      originScreen,
      teamId: teamPreference,
      beforeAction,
    });
  }, [
    clientProfileId,
    source,
    flowId,
    originScreen,
    teamPreference,
    beforeAction,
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
