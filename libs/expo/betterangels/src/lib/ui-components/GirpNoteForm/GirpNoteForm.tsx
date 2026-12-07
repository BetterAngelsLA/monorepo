import {
  Colors,
  FontSizes,
  Radiuses,
  Spacings,
} from '@monorepo/expo/shared/static';
import {
  Button,
  KeyboardAwareScrollView,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  prefixMarkdownLine,
  wrapMarkdownSelection,
} from '../../hmisDirect/utils/noteEditorMarkdownHmis';
import { generateGirpNote } from './generateGirpNote';

export type TGirpServiceType = {
  id: string;
  service?: {
    label: string;
  } | null;
  serviceOther?: string | null;
};

type TProps = {
  onDone: (note: string) => void;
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

  const [localNote, setLocalNote] = useState<string>(note || '');
  const selectionRef = useRef({ start: 0, end: 0 });
  const inputRef = useRef<TextInput>(null);

  const wrapSelection = (marker: string, placeholder: string) => {
    const { start, end } = selectionRef.current;
    const result = wrapMarkdownSelection(
      localNote,
      start,
      end,
      marker,
      placeholder,
    );

    setLocalNote(result.text);
    selectionRef.current = { start: result.cursor, end: result.cursor };
    inputRef.current?.setNativeProps({
      selection: { start: result.cursor, end: result.cursor },
    });
    inputRef.current?.focus();
  };

  const prefixLine = (prefix: string) => {
    const result = prefixMarkdownLine(
      localNote,
      selectionRef.current.start,
      prefix,
    );

    setLocalNote(result.text);
    selectionRef.current = { start: result.cursor, end: result.cursor };
    inputRef.current?.setNativeProps({
      selection: { start: result.cursor, end: result.cursor },
    });
    inputRef.current?.focus();
  };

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

    setLocalNote(generated);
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

          <View style={styles.toolbar}>
            <Pressable
              accessibilityLabel="Bold"
              accessibilityHint="wrap the selected text in bold markers"
              onPress={() => wrapSelection('**', 'bold')}
              style={styles.toolbarButton}
            >
              <TextBold size="sm">B</TextBold>
            </Pressable>
            <Pressable
              accessibilityLabel="Italic"
              accessibilityHint="wrap the selected text in italic markers"
              onPress={() => wrapSelection('_', 'italic')}
              style={styles.toolbarButton}
            >
              <TextRegular size="sm" style={styles.italic}>
                I
              </TextRegular>
            </Pressable>
            <Pressable
              accessibilityLabel="Bullet list"
              accessibilityHint="start the current line as a bullet"
              onPress={() => prefixLine('- ')}
              style={styles.toolbarButton}
            >
              <TextRegular size="sm">• List</TextRegular>
            </Pressable>
            <Pressable
              accessibilityLabel="Numbered list"
              accessibilityHint="start the current line as a numbered item"
              onPress={() => prefixLine('1. ')}
              style={styles.toolbarButton}
            >
              <TextRegular size="sm">1. List</TextRegular>
            </Pressable>
          </View>

          <View style={{ flexGrow: 1 }}>
            <TextInput
              ref={inputRef}
              editable={!disabled}
              onSelectionChange={(event) => {
                selectionRef.current = event.nativeEvent.selection;
              }}
              value={localNote}
              onChangeText={setLocalNote}
              multiline
              accessibilityHint="area to write a note"
              textAlignVertical="top"
              accessibilityLabel="Note input"
              style={styles.input}
              placeholder={
                'Tap “Generate” to auto-draft a note in GIRP format. When finished, tap Done.”'
              }
            />
          </View>
        </View>
      </KeyboardAwareScrollView>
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
        <View
          style={{
            flex: 1,
          }}
        >
          <Button
            disabled={disabled}
            onPress={() => {
              localNote ? setLocalNote('') : generateNote();
            }}
            height="xl"
            accessibilityHint={
              localNote ? 'Clears GIRP note' : 'Generates GIRP note'
            }
            size="full"
            variant="secondary"
            title={(!!localNote && 'Clear') || 'Generate'}
          />
        </View>

        <View style={{ flex: 1 }}>
          <Button
            disabled={disabled || !localNote.trim().length}
            onPress={() => onDone(localNote.trim())}
            height="xl"
            accessibilityHint="clears HMIS input"
            size="full"
            variant="primary"
            title="Done"
          />
        </View>
      </View>
    </>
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
    minWidth: 40,
    minHeight: 36,
    paddingHorizontal: Spacings.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.NEUTRAL_LIGHT,
    borderRadius: Radiuses.xs,
    backgroundColor: Colors.WHITE,
  },
  italic: {
    fontStyle: 'italic',
  },
  input: {
    flex: 1,
    padding: Spacings.sm,
    fontFamily: 'Poppins-Regular',
    fontSize: FontSizes.md.fontSize,
    color: Colors.PRIMARY_EXTRA_DARK,
    backgroundColor: Colors.WHITE,
    borderColor: Colors.NEUTRAL_LIGHT,
    borderWidth: 1,
    borderRadius: Radiuses.xs,
    alignItems: 'center',
    flexDirection: 'row',
  },
});
