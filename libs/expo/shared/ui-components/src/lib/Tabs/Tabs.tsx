import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Tab } from './Tab';

type TProps<T extends string | number> = {
  tabs: readonly T[];
  selectedTab: T;
  onTabPress: (tab: T) => void;
  getLabel?: (tab: T) => string;
  style?: ViewStyle;
};

export function Tabs<T extends string | number>(props: TProps<T>) {
  const {
    tabs,
    selectedTab,
    onTabPress,
    getLabel = (t) => String(t),
    style,
  } = props;

  const scrollRef = useRef<ScrollView>(null);
  const scrollX = useRef(0);
  const viewportWidth = useRef(0);
  const [positions, setPositions] = useState(
    () => new Map<T, { x: number; width: number }>(),
  );

  const rememberLayout = (tab: T) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;

    setPositions((current) => {
      const existing = current.get(tab);

      if (existing?.x === x && existing.width === width) {
        return current;
      }

      const next = new Map(current);

      next.set(tab, { x, width });

      return next;
    });
  };

  // A bar with more tabs than fit can open on a selected tab that is off
  // screen, or select a tab that is half clipped at an edge. Bring it into
  // view — but only when it is not already fully visible, so selecting a
  // visible tab never scrolls the row under the user's finger.
  useEffect(() => {
    const position = positions.get(selectedTab);

    if (!position || !viewportWidth.current) {
      return;
    }

    const padding = Spacings.sm;
    const left = scrollX.current + padding;
    const right = scrollX.current + viewportWidth.current - padding;

    if (position.x >= left && position.x + position.width <= right) {
      return;
    }

    const targetX =
      position.x < left
        ? position.x - padding
        : position.x + position.width - viewportWidth.current + padding;

    scrollRef.current?.scrollTo({
      x: Math.max(0, targetX),
      animated: true,
    });
  }, [selectedTab, positions]);

  return (
    <View
      style={[styles.container, style]}
      onLayout={(event) => {
        viewportWidth.current = event.nativeEvent.layout.width;
      }}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsHorizontalScrollIndicator={false}
        onScroll={(event) => {
          scrollX.current = event.nativeEvent.contentOffset.x;
        }}
        scrollEventThrottle={16}
        horizontal
      >
        {tabs.map((tab) => (
          <Tab
            key={String(tab)}
            value={tab}
            label={getLabel(tab)}
            selected={tab === selectedTab}
            onPress={onTabPress}
            onLayout={rememberLayout(tab)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Edge padding: without it a scrolled row is cut flush against the screen
  // edge with no gutter.
  content: {
    backgroundColor: Colors.WHITE,
    paddingHorizontal: Spacings.sm,
  },
  container: {
    backgroundColor: Colors.WHITE,
    borderTopWidth: 1,
    borderColor: Colors.NEUTRAL_LIGHT,
  },
});
