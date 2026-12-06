import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { ReactElement, memo } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import TextButton from '../TextButton';

type TabItemProps<T extends string | number> = {
  value: T;
  label: string;
  selected: boolean;
  onPress: (value: T) => void;
  style?: ViewStyle;
  onLayout?: (event: LayoutChangeEvent) => void;
};

const TabItem = <T extends string | number>(props: TabItemProps<T>) => {
  const { value, label, selected, onPress, style, onLayout } = props;
  return (
    <View
      style={[styles.tab, style]}
      onLayout={onLayout}
      testID={`tab-${String(value)}`}
    >
      <TextButton
        onPress={() => onPress(value)}
        style={styles.textBtn}
        regular={!selected}
        title={label}
        accessibilityHint={`select ${label} tab`}
      />
      <Pressable
        style={styles.pressable}
        accessibilityRole="button"
        accessibilityHint={`select ${label} tab`}
        onPress={() => onPress(value)}
      >
        <Text style={styles.tabText}>{label}</Text>
      </Pressable>
      {selected && <View style={styles.underline} testID="tab-underline" />}
    </View>
  );
};

export const Tab = memo(TabItem) as <T extends string | number>(
  p: TabItemProps<T>,
) => ReactElement;

const styles = StyleSheet.create({
  tab: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Absolute, not a border: a border on the selected tab makes it taller than
  // its neighbours and the row shifts by its width on every selection.
  underline: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: Colors.PRIMARY,
  },
  textBtn: {
    position: 'absolute',
    zIndex: 100,
    padding: Spacings.sm,
  },
  pressable: {
    padding: Spacings.sm,
    justifyContent: 'center',
    opacity: 0,
  },
  tabText: {
    letterSpacing: 0.4,
    textAlign: 'center',
    fontFamily: 'Poppins-SemiBold',
    fontSize: FontSizes.md.fontSize,
    lineHeight: FontSizes.md.lineHeight,
  },
});
