import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  Button,
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { StyleSheet, View } from 'react-native';
import {
  pendingStepLabelHmis,
  TPendingAttachStep,
} from '../pendingAttachHmis';

type TProps = {
  onEdit: () => void;
  onRetry: () => void;
  retrying: boolean;
  steps: TPendingAttachStep[];
};

function listLabels(steps: TPendingAttachStep[]): string {
  const labels = steps.map(pendingStepLabelHmis);

  if (labels.length === 1) return labels[0];

  return `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
}

/** The note exists in Clarity, but some of what we own did not attach. */
export function PendingAttachBannerHmis(props: TProps) {
  const { onEdit, onRetry, retrying, steps } = props;

  if (!steps.length) return null;

  return (
    <View style={styles.container}>
      <TextBold size="sm">Some details were not saved</TextBold>
      <TextRegular size="sm">
        The note is in Clarity, but its {listLabels(steps)} did not attach.
      </TextRegular>
      <View style={styles.actions}>
        <View style={styles.retry}>
          <Button
            title={retrying ? 'Retrying…' : 'Retry'}
            variant="primary"
            size="full"
            fontSize="sm"
            disabled={retrying}
            onPress={onRetry}
            accessibilityHint="retry attaching the missing note details"
          />
        </View>
        <TextButton
          title="Open note"
          fontSize="sm"
          disabled={retrying}
          onPress={onEdit}
          accessibilityHint="open the note form to finish the details"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacings.xs,
    padding: Spacings.sm,
    borderRadius: Radiuses.xs,
    borderWidth: 1,
    borderColor: Colors.PRIMARY_LIGHT,
    backgroundColor: Colors.PRIMARY_EXTRA_LIGHT,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.sm,
  },
  retry: {
    flex: 1,
  },
});
