import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { ReactNode, RefObject, useCallback, useEffect, useState } from 'react';
import {
  DimensionValue,
  Pressable,
  ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import TextMedium from '../TextMedium';
import TextRegular from '../TextRegular';

type TSpacing = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface IFieldCardProps {
  children: ReactNode;
  title: string;
  actionName: ReactNode;
  testId?: string;
  required?: boolean;
  mb?: TSpacing;
  mt?: TSpacing;
  my?: TSpacing;
  mx?: TSpacing;
  ml?: TSpacing;
  mr?: TSpacing;
  error?: string | undefined;
  expanded?: string | null;
  setExpanded: () => void;
  info?: ReactNode;
  childHeight?: DimensionValue | undefined;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  overflow?: 'hidden' | 'visible' | 'scroll' | undefined;
}

/**
 * `ReactNode` admits a plain string, and a `View` cannot contain a text node —
 * native throws outright and react-native-web logs "Unexpected text node". Render
 * text the way every element call site already does, and treat an empty string as
 * no action at all rather than as content.
 *
 * Exported for its own unit test: the empty case has no *native* symptom, so it
 * cannot be pinned through a rendered tree.
 */
export function renderActionName(actionName: ReactNode): ReactNode {
  if (typeof actionName !== 'string') return actionName;
  if (actionName === '') return null;

  return <TextMedium size="sm">{actionName}</TextMedium>;
}

export function FieldCard(props: IFieldCardProps) {
  const {
    children,
    title,
    testId,
    mb,
    mt,
    mr,
    ml,
    my,
    mx,
    actionName,
    required,
    error,
    expanded,
    setExpanded,
    info,
    childHeight,
    scrollRef,
    overflow = 'hidden',
  } = props;
  const [place, setPlace] = useState<null | number>(null);

  const scrollToElement = useCallback(() => {
    if (!place || !scrollRef) return;

    scrollRef.current?.scrollTo({
      x: 0,
      y: place,
      animated: true,
    });
  }, [place, scrollRef]);

  useEffect(() => {
    if (!place) return;
    scrollToElement();
  }, [place, scrollToElement]);

  return (
    <Pressable
      onPress={() => {
        setExpanded();
      }}
      testID={testId}
      onLayout={(event) => {
        const layout = event.nativeEvent.layout;
        expanded === title && scrollRef
          ? setTimeout(() => {
              setPlace(layout.y);
            }, 300)
          : setPlace(null);
      }}
      // accessible - these a11y fields are commented out and
      // accessible is set to FALSE pending: DEV-2513: Make FieldCard a11y compliant
      // accessibilityRole="button"
      // accessibilityHint={`expands ${title} field`}
      accessible={false}
      style={({ pressed }) => [
        styles.container,
        {
          marginBottom: mb && Spacings[mb],
          marginTop: mt && Spacings[mt],
          marginLeft: ml && Spacings[ml],
          marginRight: mr && Spacings[mr],
          marginHorizontal: mx && Spacings[mx],
          marginVertical: my && Spacings[my],
          backgroundColor: pressed ? Colors.GRAY_PRESSED : Colors.WHITE,
          borderColor:
            !!error && expanded !== title ? Colors.ERROR : Colors.NEUTRAL_LIGHT,
        },
      ]}
    >
      <View style={[styles.header]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {expanded === title ? (
            <TextMedium size="lg">{title}</TextMedium>
          ) : (
            <TextRegular size="sm">{title}</TextRegular>
          )}
          {required && <TextRegular color={Colors.ERROR}>*</TextRegular>}
          {info && info}
        </View>
        {renderActionName(actionName)}
      </View>
      {!!error && (
        <TextRegular mt="xs" color={Colors.ERROR}>
          {error}
        </TextRegular>
      )}
      <View
        style={{
          height: childHeight,
          overflow,
          marginTop: expanded === title ? Spacings.sm : Spacings.md,
          marginBottom: expanded === title ? Spacings.md : 0,
        }}
      >
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacings.sm,
    borderRadius: Radiuses.xs,
    backgroundColor: Colors.WHITE,
    borderWidth: 1,
  },
  header: {
    paddingTop: Spacings.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacings.xs,
  },
});
