import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import type { RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import type {
  EnrichedTextInputInstance,
  OnChangeStateEvent,
} from 'react-native-enriched-html';

type TProps = {
  editorRef: RefObject<EnrichedTextInputInstance | null>;
  styleState: OnChangeStateEvent | null;
  disabled?: boolean;
};

export function GirpNoteFormatToolbar({
  editorRef,
  styleState,
  disabled,
}: TProps) {
  return (
    <View style={styles.toolbar}>
      <ToolbarButton
        icon="bold"
        accessibilityLabel="Bold"
        accessibilityHint="format selection as bold"
        active={!!styleState?.bold.isActive}
        disabled={!!disabled || !!styleState?.bold.isBlocking}
        onPress={() => editorRef.current?.toggleBold()}
      />
      <ToolbarButton
        icon="italic"
        accessibilityLabel="Italic"
        accessibilityHint="format selection as italic"
        active={!!styleState?.italic.isActive}
        disabled={!!disabled || !!styleState?.italic.isBlocking}
        onPress={() => editorRef.current?.toggleItalic()}
      />
      <ToolbarButton
        icon="underline"
        accessibilityLabel="Underline"
        accessibilityHint="format selection as underline"
        active={!!styleState?.underline.isActive}
        disabled={!!disabled || !!styleState?.underline.isBlocking}
        onPress={() => editorRef.current?.toggleUnderline()}
      />
      <ToolbarButton
        icon="bullet"
        accessibilityLabel="Bullet list"
        accessibilityHint="format line as a bullet list"
        active={!!styleState?.unorderedList.isActive}
        disabled={!!disabled || !!styleState?.unorderedList.isBlocking}
        onPress={() => editorRef.current?.toggleUnorderedList()}
      />
      <ToolbarButton
        icon="numbered"
        accessibilityLabel="Numbered list"
        accessibilityHint="format line as a numbered list"
        active={!!styleState?.orderedList.isActive}
        disabled={!!disabled || !!styleState?.orderedList.isBlocking}
        onPress={() => editorRef.current?.toggleOrderedList()}
      />
      <ToolbarButton
        icon="checkbox"
        accessibilityLabel="Checkbox list"
        accessibilityHint="format line as a checkbox list"
        active={!!styleState?.checkboxList.isActive}
        disabled={!!disabled || !!styleState?.checkboxList.isBlocking}
        onPress={() => editorRef.current?.toggleCheckboxList(true)}
      />
      <ToolbarButton
        icon="quote"
        accessibilityLabel="Blockquote"
        accessibilityHint="format line as a blockquote"
        active={!!styleState?.blockQuote.isActive}
        disabled={!!disabled || !!styleState?.blockQuote.isBlocking}
        onPress={() => editorRef.current?.toggleBlockQuote()}
      />
    </View>
  );
}

type TToolbarIcon =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'bullet'
  | 'numbered'
  | 'checkbox'
  | 'quote';

function ToolbarButton(props: {
  icon: TToolbarIcon;
  accessibilityLabel: string;
  accessibilityHint: string;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const color = props.active ? Colors.PRIMARY : Colors.PRIMARY_EXTRA_DARK;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={{ disabled: props.disabled, selected: props.active }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.toolbarButton,
        props.active && styles.toolbarButtonActive,
        props.disabled && styles.toolbarButtonDisabled,
      ]}
    >
      <FormatIcon icon={props.icon} color={color} />
    </Pressable>
  );
}

function FormatIcon({ icon, color }: { icon: TToolbarIcon; color: string }) {
  if (icon === 'bold') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path
          d="M7 5h5.2a3.8 3.8 0 0 1 0 7.6H7V5Z"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Path
          d="M7 12.6h6a3.7 3.7 0 0 1 0 7.4H7v-7.4Z"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (icon === 'italic') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path
          d="M10 5h7M7 19h7M14 5l-4 14"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  if (icon === 'bullet') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Circle cx={5} cy={7} r={1.6} fill={color} />
        <Circle cx={5} cy={12} r={1.6} fill={color} />
        <Circle cx={5} cy={17} r={1.6} fill={color} />
        <Path
          d="M9 7h11M9 12h11M9 17h11"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  if (icon === 'underline') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path
          d="M7 4v6a5 5 0 0 0 10 0V4M5 20h14"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  if (icon === 'checkbox') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Rect
          x={4}
          y={4}
          width={16}
          height={16}
          rx={3}
          stroke={color}
          strokeWidth={2}
        />
        <Path
          d="m8 12 3 3 5-6"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (icon === 'quote') {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path
          d="M9 7H5v6h4v4H5M19 7h-4v6h4v4h-4"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <SvgText
        x={2}
        y={9}
        fill={color}
        fontSize={8}
        fontFamily="Poppins-SemiBold"
      >
        1
      </SvgText>
      <SvgText
        x={2}
        y={16}
        fill={color}
        fontSize={8}
        fontFamily="Poppins-SemiBold"
      >
        2
      </SvgText>
      <SvgText
        x={2}
        y={23}
        fill={color}
        fontSize={8}
        fontFamily="Poppins-SemiBold"
      >
        3
      </SvgText>
      <Path
        d="M8 6h13M8 13h13M8 20h13"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xxs,
    paddingHorizontal: Spacings.xxs,
  },
  toolbarButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radiuses.xs,
  },
  toolbarButtonActive: {
    backgroundColor: Colors.PRIMARY_EXTRA_LIGHT,
  },
  toolbarButtonDisabled: {
    opacity: 0.5,
  },
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
});
