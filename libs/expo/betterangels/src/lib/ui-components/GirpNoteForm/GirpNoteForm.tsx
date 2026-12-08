import {
  Colors,
  FontSizes,
  Radiuses,
  Spacings,
} from '@monorepo/expo/shared/static';
import {
  Button,
  KeyboardAwareScrollView,
  KeyboardStickyView,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  EnrichedTextInput,
  type EnrichedTextInputInstance,
  type OnChangeStateEvent,
} from 'react-native-enriched-html';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  plainTextToClarityHtmlHmis,
  sanitizeClarityNoteHtmlHmis,
} from '../../hmisDirect/utils/clarityNoteHtmlHmis';
import { stripHtml } from '../../hmisDirect/utils/stripHtml';
import { generateGirpNote } from './generateGirpNote';

export type TGirpServiceType = {
  id: string;
  service?: {
    label: string;
  } | null;
  serviceOther?: string | null;
};

type TProps = {
  onDone: (html: string) => void;
  note?: string;
  disabled?: boolean;
  purpose?: string;
  providedServices?: TGirpServiceType[];
  requestedServices?: TGirpServiceType[];
};

export function GirpNoteForm(props: TProps) {
  const {
    note,
    onDone,
    purpose,
    providedServices,
    requestedServices,
    disabled,
  } = props;

  const editorRef = useRef<EnrichedTextInputInstance>(null);
  const [localText, setLocalText] = useState<string>(() =>
    stripHtml(note ?? ''),
  );
  const [styleState, setStyleState] = useState<OnChangeStateEvent | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(Platform.OS === 'web');
  const [editorFocused, setEditorFocused] = useState(false);

  useEffect(() => {
    const focus = setTimeout(() => editorRef.current?.focus(), 300);

    return () => clearTimeout(focus);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const show = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardVisible(false),
    );

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const insets = useSafeAreaInsets();
  const bottomOffset = insets.bottom;

  const providedServicesList = (providedServices ?? [])
    .map((s) => s.service?.label ?? s.serviceOther)
    .filter((v): v is string => v != null);

  const requestedServicesList = (requestedServices ?? [])
    .map((s) => s.service?.label ?? s.serviceOther)
    .filter((v): v is string => v != null);

  function generateNote() {
    const generated = generateGirpNote({
      purpose,
      providedServicesList,
      requestedServicesList,
    });

    editorRef.current?.setValue(plainTextToClarityHtmlHmis(generated));
    setLocalText(generated);
  }

  async function handleDone() {
    const html = sanitizeClarityNoteHtmlHmis(
      (await editorRef.current?.getHTML()) ?? '',
    );

    if (!stripHtml(html).trim()) return;

    onDone(html);
  }

  return (
    <>
      <KeyboardAwareScrollView>
        <View style={styles.container}>
          <TextBold size="lg">Write Note</TextBold>
          <TextRegular size="md">
            Use the generated text below to get started. When finished, tap
            “Done.”
          </TextRegular>

          <EnrichedTextInput
            ref={editorRef}
            autoFocus
            editable={!disabled}
            defaultValue={note || ''}
            onFocus={() => setEditorFocused(true)}
            onBlur={() => setEditorFocused(false)}
            onChangeText={(event) => setLocalText(event.nativeEvent.value)}
            onChangeState={(event) => setStyleState(event.nativeEvent)}
            accessibilityLabel="Note input"
            accessibilityHint="area to write a note"
            scrollEnabled={false}
            placeholder={
              'Tap “Generate” to auto-draft a note in GIRP format. When finished, tap Done.”'
            }
            style={styles.input}
          />
        </View>
      </KeyboardAwareScrollView>
      <KeyboardStickyView>
        {(keyboardVisible || editorFocused) && (
          <View style={styles.toolbar}>
            <ToolbarButton
              label="B"
              accessibilityLabel="Bold"
              accessibilityHint="format selection as bold"
              active={!!styleState?.bold.isActive}
              disabled={disabled || !!styleState?.bold.isBlocking}
              onPress={() => editorRef.current?.toggleBold()}
              bold
            />
            <ToolbarButton
              label="I"
              accessibilityLabel="Italic"
              accessibilityHint="format selection as italic"
              active={!!styleState?.italic.isActive}
              disabled={disabled || !!styleState?.italic.isBlocking}
              onPress={() => editorRef.current?.toggleItalic()}
              italic
            />
            <ToolbarButton
              label="• List"
              accessibilityLabel="Bullet list"
              accessibilityHint="format line as a bullet list"
              active={!!styleState?.unorderedList.isActive}
              disabled={disabled || !!styleState?.unorderedList.isBlocking}
              onPress={() => editorRef.current?.toggleUnorderedList()}
            />
            <ToolbarButton
              label="1. List"
              accessibilityLabel="Numbered list"
              accessibilityHint="format line as a numbered list"
              active={!!styleState?.orderedList.isActive}
              disabled={disabled || !!styleState?.orderedList.isBlocking}
              onPress={() => editorRef.current?.toggleOrderedList()}
            />
          </View>
        )}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: Colors.WHITE,
            padding: Spacings.sm,
            paddingBottom: bottomOffset + Spacings.sm,
            gap: Spacings.xs,
            elevation: 5,
            shadowColor: '#CCC',
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: 0.3,
            shadowRadius: Radiuses.xxs,
          }}
        >
          <View style={{ flex: 1 }}>
            <Button
              disabled={disabled}
              onPress={() => {
                if (localText) {
                  editorRef.current?.setValue('');
                  setLocalText('');
                } else {
                  generateNote();
                }
              }}
              height="xl"
              accessibilityHint={
                localText ? 'Clears GIRP note' : 'Generates GIRP note'
              }
              size="full"
              variant="secondary"
              title={(!!localText && 'Clear') || 'Generate'}
            />
          </View>

          <View style={{ flex: 1 }}>
            <Button
              disabled={disabled || !localText.trim().length}
              onPress={() => {
                void handleDone();
              }}
              height="xl"
              accessibilityHint="clears HMIS input"
              size="full"
              variant="primary"
              title="Done"
            />
          </View>
        </View>
      </KeyboardStickyView>
    </>
  );
}

function ToolbarButton(props: {
  label: string;
  accessibilityLabel: string;
  accessibilityHint: string;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
  bold?: boolean;
  italic?: boolean;
}) {
  return (
    <Pressable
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
      <TextRegular
        size="sm"
        style={
          props.bold ? styles.bold : props.italic ? styles.italic : undefined
        }
      >
        {props.label}
      </TextRegular>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacings.sm,
    flex: 1,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacings.xs,
  },
  toolbarButton: {
    minWidth: 44,
    minHeight: 40,
    paddingHorizontal: Spacings.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.NEUTRAL_LIGHT,
    borderRadius: Radiuses.xs,
    backgroundColor: Colors.WHITE,
  },
  toolbarButtonActive: {
    borderColor: Colors.PRIMARY,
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
  input: {
    flex: 1,
    minHeight: 260,
    padding: Spacings.sm,
    fontFamily: 'Poppins-Regular',
    fontSize: FontSizes.md.fontSize,
    color: Colors.PRIMARY_EXTRA_DARK,
    backgroundColor: Colors.WHITE,
    borderColor: Colors.NEUTRAL_LIGHT,
    borderWidth: 1,
    borderRadius: Radiuses.xs,
  },
});
