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
  evaluateConstraintCondition,
  fieldKind,
  fieldLabel,
  isScreenFieldVisible,
} from '../../../../hmisDirect/programForms/programFormHmis';
import { hasStartedHmis } from '../../../../hmisDirect/utils';

type TProps = {
  clientHmisId: string;
  item: HmisDirectClientProgramItem;
  onUnenroll: () => void;
};

type TAnswerSection = {
  key: string;
  title: string;
  fields: { field: HmisDirectScreenField; value: string }[];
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

  if (typeof value === 'object') {
    return null;
  }

  if (fieldKind(field) === 'checkbox') {
    if (value === true || value === 1 || value === '1') {
      return 'Yes';
    }

    if (value === false || value === 0 || value === '0') {
      return 'No';
    }

    return String(value);
  }

  return String(value);
}

function buildAnswerSections(
  fields: HmisDirectScreenField[],
  answers: Record<string, unknown>,
): TAnswerSection[] {
  const sections: TAnswerSection[] = [];
  let current: TAnswerSection = {
    key: 'program-information',
    title: 'Program information',
    fields: [],
  };

  const addCurrent = () => {
    if (current.fields.length) {
      sections.push(current);
    }
  };

  for (const field of fields) {
    if (field.type === 2) {
      const title = field.display_name?.trim();
      if (!title) {
        continue;
      }

      const visible =
        !field.hidden &&
        evaluateConstraintCondition(field.constraintConditions, answers);

      if (visible) {
        addCurrent();
        current = {
          key: `section-${field.id}`,
          title,
          fields: [],
        };
      } else {
        addCurrent();
        current = {
          key: 'program-information',
          title: 'Program information',
          fields: [],
        };
      }
      continue;
    }

    const name = field.field?.name?.trim();

    if (field.type !== 1 || !name || !isScreenFieldVisible(field, answers)) {
      continue;
    }

    const value = formatAnswer(field, answers[name]);
    if (value) {
      current.fields.push({ field, value });
    }
  }

  addCurrent();
  return sections;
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
  const enrolledBy = [item.user?.first_name, item.user?.last_name]
    .filter(Boolean)
    .join(' ');
  const referredBy = [
    item.referralNotDeleted?.user?.first_name,
    item.referralNotDeleted?.user?.last_name,
  ]
    .filter(Boolean)
    .join(' ');
  const {
    data: enrollmentData,
    isLoading: loadingAnswers,
    isError: answersError,
  } = useProgramEnrollmentAnswersHmis(clientHmisId, item);
  const isActive = !end_date && hasStartedHmis(start_date);
  const canUnenroll = isActive && !!item.program?.template?.exit_screen;

  const sections = buildAnswerSections(
    enrollmentData?.screen.screenFields ?? [],
    enrollmentData?.screenValues ?? {},
  );
  const hasAnswers = sections.length > 0;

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

        {loadingAnswers && (
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            Loading enrollment details…
          </TextRegular>
        )}

        {!loadingAnswers && !hasAnswers && (
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            {answersError
              ? 'Could not load the enrollment details.'
              : 'No enrollment details are available.'}
          </TextRegular>
        )}

        {(!!enrolledBy || !!referredBy) && (
          <View style={styles.details}>
            {!!enrolledBy && (
              <DetailRow label="Enrolled by" value={enrolledBy} />
            )}
            {!!referredBy && (
              <DetailRow label="Referred by" value={referredBy} />
            )}
          </View>
        )}

        {sections.map((section) => (
          <View key={section.key} style={styles.details}>
            <TextBold size="sm">{section.title}</TextBold>
            {section.fields.map(({ field, value }) => (
              <DetailRow
                key={`${section.key}-${field.id}`}
                label={fieldLabel(field)}
                value={value}
              />
            ))}
          </View>
        ))}
      </ScrollView>

      {canUnenroll && (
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
