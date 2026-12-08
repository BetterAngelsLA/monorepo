import {
  Colors,
  Radiuses,
  Spacings,
  TMarginProps,
} from '@monorepo/expo/shared/static';
import { ReactNode, RefObject, useCallback, useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import Loading from '../Loading';
import TextMedium from '../TextMedium';
import TextRegular from '../TextRegular';

interface IFieldCardProps extends TMarginProps {
  title: string;
  actionName?: ReactNode;
  testId?: string;
  required?: boolean;
  error?: string | undefined;
  /** Presentation state for the card. Slot visibility is controlled by the caller. */
  expanded?: boolean;
  /** Makes the header and summary act as triggers. Omit for a static card. */
  onToggle?: () => void;
  /**
   * Display-only content for the collapsed state. When `onToggle` is provided,
   * this content is rendered inside a trigger alongside the header, so it must
   * not contain interactive controls. Visibility is controlled by the caller.
   */
  summary?: ReactNode;
  /**
   * The card body. It is never wrapped in a Pressable, so inputs and buttons
   * remain independent of the card trigger.
   */
  children?: ReactNode;
  info?: ReactNode;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  loading?: boolean;
  disabled?: boolean;
  /** Exposes the header trigger as an accessible button. */
  accessible?: boolean;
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
    title,
    actionName,
    testId,
    required,
    mb,
    mt,
    mr,
    ml,
    my,
    mx,
    error,
    expanded = false,
    onToggle,
    summary,
    children,
    info,
    scrollRef,
    loading,
    disabled,
    accessible,
  } = props;
  const [place, setPlace] = useState<null | number>(null);
  const [pressed, setPressed] = useState(false);

  const isExpanded = expanded;
  const isTrigger = !!onToggle;

  const handleLayout = (event: LayoutChangeEvent) => {
    const layout = event.nativeEvent.layout;

    if (isExpanded && scrollRef) {
      setTimeout(() => {
        setPlace(layout.y);
      }, 300);
    } else {
      setPlace(null);
    }
  };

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

  const pressHandlers = {
    onPress: () => {
      setPressed(false);
      onToggle?.();
    },
    onPressIn: () => setPressed(true),
    onPressOut: () => setPressed(false),
    disabled,
  };

  const headerPressHandlers = accessible
    ? {
        ...pressHandlers,
        accessible: true,
        accessibilityRole: 'button' as const,
        accessibilityHint: isExpanded
          ? `collapses ${title} field`
          : `expands ${title} field`,
      }
    : { ...pressHandlers, accessible: false };

  const headerContent = (
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {isExpanded ? (
          <TextMedium size="lg">{title}</TextMedium>
        ) : (
          <TextRegular size="sm">{title}</TextRegular>
        )}
        {required && <TextRegular color={Colors.ERROR}>*</TextRegular>}
        {info && info}
      </View>
      {renderActionName(actionName)}
    </View>
  );

  const header = isTrigger ? (
    <Pressable {...headerPressHandlers}>{headerContent}</Pressable>
  ) : (
    headerContent
  );

  const summaryContent = summary ? (
    isTrigger ? (
      <Pressable {...pressHandlers} accessible={false}>
        {summary}
      </Pressable>
    ) : (
      summary
    )
  ) : null;

  return (
    <View
      testID={testId}
      onLayout={handleLayout}
      style={[
        styles.container,
        {
          marginBottom: mb && Spacings[mb],
          marginTop: mt && Spacings[mt],
          marginLeft: ml && Spacings[ml],
          marginRight: mr && Spacings[mr],
          marginHorizontal: mx && Spacings[mx],
          marginVertical: my && Spacings[my],
          backgroundColor: pressed ? Colors.GRAY_PRESSED : Colors.WHITE,
          borderColor: error ? Colors.ERROR : Colors.NEUTRAL_LIGHT,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {loading && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.loading]}
        >
          <Loading />
        </View>
      )}
      {header}
      {!!error && (
        <TextRegular mt="xs" color={Colors.ERROR}>
          {error}
        </TextRegular>
      )}
      <View
        style={{
          marginTop: isExpanded ? Spacings.sm : Spacings.md,
          marginBottom: isExpanded ? Spacings.md : 0,
        }}
      >
        {summaryContent}
        {children}
      </View>
    </View>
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
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
});
