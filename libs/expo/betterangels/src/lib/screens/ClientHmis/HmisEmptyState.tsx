import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { TextBold, TextRegular } from '@monorepo/expo/shared/ui-components';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

type TProps = {
  body: string;
  icon: ReactNode;
  title: string;
};

/**
 * The empty state shared by the HMIS tabs, matching the BetterAngels empty
 * state's icon badge and centered copy.
 */
export function HmisEmptyState({ body, icon, title }: TProps) {
  return (
    <View style={styles.container}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.iconContainer}
      >
        {icon}
      </View>
      <View style={styles.textContainer}>
        <TextBold
          accessibilityRole="header"
          size="xsm"
          color={Colors.NEUTRAL_EXTRA_DARK}
          textAlign="center"
        >
          {title}
        </TextBold>
        <TextRegular
          size="sm"
          color={Colors.NEUTRAL_EXTRA_DARK}
          textAlign="center"
        >
          {body}
        </TextRegular>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: Spacings.xl,
    paddingHorizontal: Spacings.lg,
    gap: Spacings.md,
  },
  iconContainer: {
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radiuses.xxxl,
    backgroundColor: Colors.PRIMARY_EXTRA_LIGHT,
  },
  textContainer: {
    alignItems: 'center',
    gap: Spacings.xs,
  },
});
