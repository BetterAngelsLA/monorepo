import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  Button,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { ScrollView, StyleSheet, View } from 'react-native';
import type {
  HmisDirectClientProgramItem,
  HmisDirectScreenField,
} from '../../../../hmisDirect/api/types';
import { useProgramEnrollmentAnswersHmis } from '../../../../hmisDirect/hooks';
import {
  fieldKind,
  fieldLabel,
} from '../../../../hmisDirect/programForms/programFormHmis';
import {
  formatDateWithRelativeHmis,
  hasStartedHmis,
} from '../../../../hmisDirect/utils';

type TProps = {
  clientHmisId: string;
  item: HmisDirectClientProgramItem;
  onUnenroll: () => void;
};

function formatAnswer(
  field: HmisDirectScreenField,
  value: unknown,
): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (Array.isArray(value)) {
    const labels = value.map((entry) => {
      const option = field.options?.find(
        (candidate) => String(candidate.code) === String(entry),
      );
      return option?.value_name ?? String(entry);
    });
    return labels.join(', ') || null;
  }

  if (fieldKind(field) === 'select') {
    return (
      field.options?.find((option) => String(option.code) === String(value))
        ?.value_name ?? String(value)
    );
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (typeof value === 'object') {
    return null;
  }

  return String(value);
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
        {label}
      </TextRegular>
      <TextRegular size="sm">{value}</TextRegular>
    </View>
  );
}

export function ProgramDetailModalHmis(props: TProps) {
  const { clientHmisId, item, onUnenroll } = props;
  const { end_date, program, start_date } = item;
  const { data: enrollmentData, isLoading: loadingAnswers } =
    useProgramEnrollmentAnswersHmis(clientHmisId, item);
  const isActive = !end_date && hasStartedHmis(start_date);

  const status = isActive ? 'Active' : end_date ? 'Exited' : 'Scheduled';
  const entry = start_date ? formatDateWithRelativeHmis(start_date) : '—';
  const exit = end_date ? formatDateWithRelativeHmis(end_date) : '—';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summary}>
          <TextBold size="md">{program?.name ?? 'Program'}</TextBold>
          {!!program?.category?.value_name && (
            <TextRegular size="sm" color={Colors.PRIMARY}>
              {program.category.value_name}
            </TextRegular>
          )}
        </View>

        <View style={styles.details}>
          <DetailRow label="Status" value={status} />
          <DetailRow label="Entry" value={entry} />
          <DetailRow label="Exit" value={exit} />
          {!!item.program?.agency?.name && (
            <DetailRow label="Agency" value={item.program.agency.name} />
          )}
          {!!item.agency?.name &&
            item.agency.name !== item.program?.agency?.name && (
              <DetailRow label="Enrolling agency" value={item.agency.name} />
            )}
          <DetailRow label="Enrollment" value={String(item.id)} />
        </View>

        <View style={styles.details}>
          <TextBold size="sm">Enrollment details</TextBold>
          {loadingAnswers && (
            <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
              Loading answers…
            </TextRegular>
          )}
          {!loadingAnswers &&
            (enrollmentData?.screen.screenFields ?? [])
              .filter((field) => field.type === 1 && field.field?.name)
              .map((field) => {
                const answer = formatAnswer(
                  field,
                  enrollmentData?.screenValues[field.field?.name ?? ''],
                );

                return answer ? (
                  <DetailRow
                    key={field.id}
                    label={fieldLabel(field)}
                    value={answer}
                  />
                ) : null;
              })}
        </View>
      </ScrollView>

      {isActive && (
        <View style={styles.footer}>
          <Button
            title="Unenroll"
            onPress={onUnenroll}
            variant="negative"
            size="full"
            accessibilityHint="opens the program exit form"
            testID="hmis-program-unenroll"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT },
  content: {
    gap: Spacings.sm,
    padding: Spacings.md,
    paddingBottom: Spacings.xl,
  },
  summary: { gap: Spacings.xxs },
  details: {
    backgroundColor: Colors.WHITE,
    borderRadius: Radiuses.xs,
    padding: Spacings.sm,
    gap: Spacings.sm,
  },
  row: { gap: Spacings.xxs },
  footer: {
    backgroundColor: Colors.WHITE,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.NEUTRAL_LIGHT,
    padding: Spacings.md,
  },
});
