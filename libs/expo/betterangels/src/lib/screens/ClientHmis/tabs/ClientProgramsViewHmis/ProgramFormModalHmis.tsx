import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  BasicInput,
  Button,
  Checkbox,
  DatePicker,
  Picker,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { ErrorHmisDirect } from '../../../../hmisDirect/api/errors';
import type {
  HmisDirectAvailableProgram,
  HmisDirectScreenField,
} from '../../../../hmisDirect/api/types';
import {
  useAvailableProgramsHmis,
  useHmisApiClient,
  useProgramEnrolmentFormHmis,
} from '../../../../hmisDirect/hooks';
import {
  initialAnswers,
  isCheckedValue,
} from '../../../../hmisDirect/programForms/programAnswersHmis';
import {
  buildHmisEnrolmentPayload,
  evaluateConstraintCondition,
  fieldIsRecommended,
  fieldIsRequired,
  fieldKind,
  fieldLabel,
  isScreenFieldVisible,
  type THmisFieldKind,
  type THmisProgramAnswer,
} from '../../../../hmisDirect/programForms/programFormHmis';
import useSnackbar from '../../../../hooks/snackbar/useSnackbar';

type TProps = {
  clientHmisId: string;
  onClose: () => void;
  onEnrolled: () => void | Promise<void>;
};

type TFormItem =
  | { kind: 'section'; field: HmisDirectScreenField }
  | { kind: 'field'; field: HmisDirectScreenField };

const inputKind = (field: HmisDirectScreenField): THmisFieldKind =>
  fieldKind(field);

/** The direct Clarity enrollment workflow: program, screen and write. */
export function ProgramFormModalHmis(props: TProps) {
  const { clientHmisId, onClose, onEnrolled } = props;
  const navigation = useNavigation();
  const { apiClient } = useHmisApiClient();
  const { showSnackbar } = useSnackbar();

  const {
    data: programsData,
    isLoading: loadingPrograms,
    error: programsError,
  } = useAvailableProgramsHmis(clientHmisId);

  const programs = useMemo(
    () =>
      (programsData?.items ?? []).filter(
        (program) => !!program.template?.enroll_screen,
      ),
    [programsData],
  );

  const [programHmisId, setProgramHmisId] = useState<number | null>(null);
  const allowCloseRef = useRef(false);
  const [answers, setAnswers] = useState<
    Record<string, THmisProgramAnswer | undefined>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const seededFormRef = useRef<string | null>(null);

  const selected: HmisDirectAvailableProgram | null =
    programs.find((program) => program.id === programHmisId) ?? null;

  const {
    data: form,
    isLoading: loadingForm,
    error: formError,
  } = useProgramEnrolmentFormHmis(clientHmisId, selected);

  const formMatchesSelected =
    !!selected && !!form && form.screen.id === selected.template?.enroll_screen;
  const currentForm = formMatchesSelected ? form : null;

  useEffect(() => {
    if (!submitting) return;

    return navigation.addListener('beforeRemove', (event) => {
      if (!allowCloseRef.current) {
        event.preventDefault();
      }
    });
  }, [navigation, submitting]);

  useEffect(() => {
    if (programHmisId !== null || programs.length === 0) {
      return;
    }

    setProgramHmisId(programs[0].id);
  }, [programs, programHmisId]);

  useEffect(() => {
    if (!currentForm || programHmisId === null) {
      return;
    }

    // A refetch of the same program/screen must not throw away edits. A new
    // program (even one reusing the same screen) gets a fresh seed.
    const formKey = `${programHmisId}:${currentForm.screen.id}`;

    if (seededFormRef.current === formKey) {
      return;
    }

    seededFormRef.current = formKey;
    setAnswers(
      initialAnswers(
        currentForm.screen.screenFields,
        currentForm.emptyScreenValues,
      ),
    );
    setSubmitError(null);
  }, [currentForm, programHmisId]);

  const values = useMemo(
    () => ({ ...(currentForm?.emptyScreenValues ?? {}), ...answers }),
    [currentForm, answers],
  );

  const items = useMemo<TFormItem[]>(() => {
    const built: TFormItem[] = [];
    let section: HmisDirectScreenField | null = null;

    for (const field of currentForm?.screen.screenFields ?? []) {
      const name = field.field?.name?.trim();

      if (
        field.type === 2 &&
        !field.hidden &&
        evaluateConstraintCondition(field.constraintConditions, values)
      ) {
        section = field;
        continue;
      }

      if (field.type !== 1 || !name) {
        continue;
      }

      if (!isScreenFieldVisible(field, values)) {
        continue;
      }

      if (section) {
        built.push({ kind: 'section', field: section });
        section = null;
      }

      built.push({ kind: 'field', field });
    }

    return built;
  }, [currentForm, values]);

  const setAnswer = (name: string, value: THmisProgramAnswer) => {
    setAnswers((current) => ({ ...current, [name]: value }));
  };

  const submit = async () => {
    if (!selected || !currentForm) {
      return;
    }

    allowCloseRef.current = false;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const payload = buildHmisEnrolmentPayload({
        programId: selected.id,
        screenFields: currentForm.screen.screenFields,
        emptyScreenValues: currentForm.emptyScreenValues,
        answers,
      });

      await apiClient.createClientProgram(clientHmisId, payload);

      showSnackbar({
        message: `Enrolled in ${selected.name}.`,
        type: 'success',
      });
      allowCloseRef.current = true;
      onClose();

      // The write happened; a refetch failure is not an enrollment failure.
      void Promise.resolve(onEnrolled()).catch(() => undefined);
    } catch (caught) {
      // Clarity's response body can carry client data; only the status class
      // decides the message.
      if (caught instanceof ErrorHmisDirect) {
        setSubmitError(
          caught.status === 401
            ? 'Your HMIS session expired. Sign in again and retry.'
            : 'Clarity rejected the enrollment. Check the answers and try again.',
        );
      } else if (caught instanceof Error && caught.message) {
        setSubmitError(caught.message);
      } else {
        setSubmitError('Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (field: HmisDirectScreenField) => {
    const name = field.field?.name?.trim();

    if (!name) {
      return null;
    }

    const kind = inputKind(field);
    const value = answers[name];
    const required = fieldIsRequired(field);
    const label = `${fieldLabel(field)}${required ? ' *' : ''}`;
    const help = field.field?.tooltip?.trim();

    if (kind === 'select') {
      const options = (field.options ?? []).filter(
        (option) => option.code !== '' && option.value_name !== 'Select',
      );

      return (
        <View key={field.id} style={styles.field}>
          <TextBold size="sm">{label}</TextBold>
          <Picker
            items={options.map((option) => ({
              value: String(option.code),
              displayValue: option.value_name,
            }))}
            selectedValue={value === undefined ? null : String(value)}
            placeholder="Select"
            disabled={submitting}
            onChange={(next) => setAnswer(name, next ?? null)}
            onClear={() => setAnswer(name, null)}
            testId={`program-field-${name}`}
          />
          {!!help && (
            <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
              {help}
            </TextRegular>
          )}
        </View>
      );
    }

    if (kind === 'date') {
      return (
        <View key={field.id} style={styles.field}>
          <DatePicker
            type="numeric"
            label={label}
            value={value instanceof Date ? value : undefined}
            onChange={(date) => setAnswer(name, date ?? null)}
            onDelete={() => setAnswer(name, null)}
            disabled={submitting}
            testId={`program-field-${name}`}
          />
          {fieldIsRecommended(field) && (
            <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
              Recommended
            </TextRegular>
          )}
        </View>
      );
    }

    if (kind === 'checkbox') {
      return (
        <View key={field.id} style={styles.field}>
          <Checkbox
            label={label}
            isChecked={isCheckedValue(value)}
            onCheck={() => {
              if (!submitting) {
                setAnswer(name, !isCheckedValue(value));
              }
            }}
            accessibilityHint={`toggles ${fieldLabel(field)}`}
            testId={`program-field-${name}`}
          />
          {!!help && (
            <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
              {help}
            </TextRegular>
          )}
        </View>
      );
    }

    return (
      <View key={field.id} style={styles.field}>
        <BasicInput
          label={label}
          required={required}
          value={value === undefined ? '' : String(value)}
          onChangeText={(next) => setAnswer(name, next)}
          placeholder={help}
          disabled={submitting}
          keyboardType={kind === 'number' ? 'numeric' : 'default'}
          testID={`program-field-${name}`}
        />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {(loadingPrograms || loadingForm) && !currentForm && (
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            Loading programs…
          </TextRegular>
        )}

        {!!programsError && (
          <TextRegular size="sm" color={Colors.ERROR_DARK}>
            Could not load the available programs. Try again.
          </TextRegular>
        )}

        {!!formError && (
          <TextRegular size="sm" color={Colors.ERROR_DARK}>
            Could not load this program's enrollment form.
          </TextRegular>
        )}

        {!loadingPrograms && !programsError && programs.length === 0 && (
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            No programs are available for this client.
          </TextRegular>
        )}

        {programs.length > 1 && (
          <View style={styles.field}>
            <TextBold size="sm">Program</TextBold>
            <Picker
              items={programs.map((program) => ({
                value: String(program.id),
                displayValue: program.name,
              }))}
              selectedValue={
                programHmisId === null ? null : String(programHmisId)
              }
              placeholder="Select a program"
              disabled={submitting}
              onChange={(next) => {
                const program = programs.find(
                  (candidate) => String(candidate.id) === String(next),
                );

                seededFormRef.current = null;
                setAnswers({});
                setSubmitError(null);
                setProgramHmisId(program?.id ?? null);
              }}
              testId="program-form-program"
            />
          </View>
        )}

        {selected && programs.length === 1 && (
          <View style={styles.field}>
            <TextBold size="sm">Program</TextBold>
            <TextRegular size="sm">{selected.name}</TextRegular>
            {!!selected.description && (
              <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
                {selected.description}
              </TextRegular>
            )}
          </View>
        )}

        {items.map((item) =>
          item.kind === 'section' ? (
            <TextBold
              key={`section-${item.field.id}`}
              size="sm"
              color={Colors.PRIMARY_EXTRA_DARK}
              style={styles.section}
            >
              {item.field.display_name}
            </TextBold>
          ) : (
            renderField(item.field)
          ),
        )}

        {!!submitError && (
          <TextRegular size="sm" color={Colors.ERROR_DARK}>
            {submitError}
          </TextRegular>
        )}

        {!!selected && !!currentForm && (
          <Button
            title="Enroll"
            onPress={submit}
            variant="primary"
            size="full"
            disabled={submitting}
            loading={submitting}
            accessibilityHint="submits the program enrollment to Clarity"
            testID="program-form-submit"
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.NEUTRAL_LIGHT,
    backgroundColor: Colors.WHITE,
  },
  headerSpacer: {
    width: 64,
  },
  content: {
    padding: Spacings.sm,
    gap: Spacings.sm,
  },
  section: {
    marginTop: Spacings.sm,
  },
  field: {
    gap: Spacings.xxs,
  },
});
