import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import type { RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  FormatBoldIcon,
  FormatBulletListIcon,
  FormatCheckboxListIcon,
  FormatItalicIcon,
  FormatNumberedListIcon,
  FormatQuoteIcon,
  FormatUnderlineIcon,
} from '@monorepo/expo/shared/icons';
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
  switch (icon) {
    case 'bold':
      return <FormatBoldIcon color={color} />;
    case 'italic':
      return <FormatItalicIcon color={color} />;
    case 'underline':
      return <FormatUnderlineIcon color={color} />;
    case 'bullet':
      return <FormatBulletListIcon color={color} />;
    case 'numbered':
      return <FormatNumberedListIcon color={color} />;
    case 'checkbox':
      return <FormatCheckboxListIcon color={color} />;
    case 'quote':
      return <FormatQuoteIcon color={color} />;
  }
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
