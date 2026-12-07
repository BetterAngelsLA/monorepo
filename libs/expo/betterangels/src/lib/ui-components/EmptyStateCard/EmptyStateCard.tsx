import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { TextBold, TextRegular } from '@monorepo/expo/shared/ui-components';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type TProps = {
  title: string;
  body?: string;
  icon: ReactNode;
  badge?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * The shared BetterAngels empty-state card: a circular icon badge with
 * centered title and explanatory copy.
 */
export function EmptyStateCard({ title, body, icon, badge, style }: TProps) {
  return (
    <View style={[styles.container, style]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.iconContainer}
      >
        {icon}
        {badge}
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
        {body && (
          <TextRegular
            size="sm"
            color={Colors.NEUTRAL_EXTRA_DARK}
            textAlign="center"
          >
            {body}
          </TextRegular>
        )}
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
