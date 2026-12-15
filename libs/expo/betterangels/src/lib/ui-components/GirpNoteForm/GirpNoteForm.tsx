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
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  EnrichedTextInput,
  type EnrichedTextInputInstance,
  type OnChangeStateEvent,
} from 'react-native-enriched-html';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardToolbarContent } from '../../providers';
import {
  plainTextToClarityHtmlHmis,
  sanitizeClarityNoteHtmlHmis,
} from '../../hmisDirect/utils/clarityNoteHtmlHmis';
import { stripHtml } from '../../hmisDirect/utils/stripHtml';
import { generateGirpNote } from './generateGirpNote';
import { GirpNoteFormatToolbar } from './GirpNoteFormatToolbar';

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
  const setKeyboardToolbarContent = useKeyboardToolbarContent();
  const toolbarOwner = useMemo(() => ({}), []);

  const formatToolbar = useMemo(
    () => (
      <GirpNoteFormatToolbar
        editorRef={editorRef}
        styleState={styleState}
        disabled={disabled}
      />
    ),
    [disabled, styleState],
  );

  useEffect(() => {
    setKeyboardToolbarContent(formatToolbar, toolbarOwner);

    return () => setKeyboardToolbarContent(null, toolbarOwner);
  }, [formatToolbar, setKeyboardToolbarContent, toolbarOwner]);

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
            editable={!disabled}
            defaultValue={note || ''}
            onChangeText={(event) => setLocalText(event.nativeEvent.value)}
            onChangeState={(event) => setStyleState(event.nativeEvent)}
            accessibilityLabel="Note input"
            accessibilityHint="area to write a note"
            scrollEnabled={false}
            placeholder={'Tap “Generate” to auto-draft a note.'}
            style={styles.input}
          />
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
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacings.sm,
    flex: 1,
  },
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
