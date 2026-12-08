import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  Button,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { ErrorHmisDirect } from '../../../../hmisDirect/api/errors';
import type { HmisDirectClientProgramItem } from '../../../../hmisDirect/api/types';
import {
  useHmisApiClient,
  useProgramExitFormHmis,
} from '../../../../hmisDirect/hooks';
import { initialAnswers } from '../../../../hmisDirect/programForms/programAnswersHmis';
import {
  buildHmisEnrolmentPayload,
  type THmisProgramAnswer,
} from '../../../../hmisDirect/programForms/programFormHmis';
import useSnackbar from '../../../../hooks/snackbar/useSnackbar';
import { ProgramScreenFieldsHmis } from './ProgramScreenFieldsHmis';

type TProps = {
  clientHmisId: string;
  clientProgram: HmisDirectClientProgramItem;
  exitScreenId: number;
  onClose: () => void;
  onExited: () => void | Promise<void>;
};

export function ExitProgramModalHmis(props: TProps) {
  const { clientHmisId, clientProgram, exitScreenId, onClose, onExited } =
    props;
  const { apiClient } = useHmisApiClient();
  const { showSnackbar } = useSnackbar();

  const { data, isLoading, error } = useProgramExitFormHmis(
    clientHmisId,
    clientProgram,
    exitScreenId,
  );

  const [answers, setAnswers] = useState<
    Record<string, THmisProgramAnswer | undefined>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const seededDataRef = useRef<typeof data | null>(null);

  useEffect(() => {
    if (!data || seededDataRef.current === data) return;
    seededDataRef.current = data;
    setAnswers(
      initialAnswers(data.screen.screenFields, data.emptyScreenValues),
    );
  }, [data]);

  const submit = async () => {
    if (!data) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const { screenValues } = buildHmisEnrolmentPayload({
        programId: 0,
        screenFields: data.screen.screenFields,
        emptyScreenValues: data.emptyScreenValues,
        answers,
      });

      await apiClient.endClientProgram(
        clientHmisId,
        clientProgram.id,
        screenValues,
      );

      showSnackbar({
        message: 'Client exited from the program.',
        type: 'success',
      });
      onClose();
      void Promise.resolve(onExited()).catch(() => undefined);
    } catch (caught) {
      if (caught instanceof ErrorHmisDirect) {
        setSubmitError(
          caught.status === 401
            ? 'Your HMIS session expired. Sign in again and retry.'
            : 'Clarity rejected the program exit. Check the answers and try again.',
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

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
          Loading exit form…
        </TextRegular>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.loading}>
        <TextRegular size="sm" color={Colors.ERROR_DARK}>
          Could not load this program's exit form.
        </TextRegular>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TextBold size="sm">
          {`Exit ${clientProgram.program?.name ?? 'this program'}?`}
        </TextBold>
        <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
          This records the exit in Clarity. It does not delete the client or the
          enrollment record.
        </TextRegular>

        <ProgramScreenFieldsHmis
          fields={data.screen.screenFields}
          emptyValues={data.emptyScreenValues}
          answers={answers}
          onAnswer={(name, value) =>
            setAnswers((current) => ({ ...current, [name]: value }))
          }
          disabled={submitting}
        />

        {!!submitError && (
          <TextRegular size="sm" color={Colors.ERROR_DARK}>
            {submitError}
          </TextRegular>
        )}

        <Button
          title="Exit program"
          onPress={submit}
          variant="primary"
          size="full"
          disabled={submitting}
          loading={submitting}
          accessibilityHint="records the program exit in Clarity"
          testID="program-exit-submit"
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT },
  loading: { flex: 1, padding: Spacings.md },
  content: {
    gap: Spacings.xs,
    padding: Spacings.md,
    paddingBottom: Spacings.xl,
  },
});
