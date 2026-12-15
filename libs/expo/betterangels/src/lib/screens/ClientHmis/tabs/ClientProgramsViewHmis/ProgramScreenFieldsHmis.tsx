import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  BasicInput,
  Checkbox,
  DatePicker,
  Picker,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { StyleSheet, View } from 'react-native';
import type { HmisDirectScreenField } from '../../../../hmisDirect/api/types';
import {
  evaluateConstraintCondition,
  fieldIsRecommended,
  fieldIsRequired,
  fieldKind,
  fieldLabel,
  isScreenFieldVisible,
  type THmisProgramAnswer,
} from '../../../../hmisDirect/programForms/programFormHmis';
import { isCheckedValue } from '../../../../hmisDirect/programForms/programAnswersHmis';

type TProps = {
  fields: HmisDirectScreenField[];
  emptyValues: Record<string, unknown>;
  answers: Record<string, THmisProgramAnswer | undefined>;
  onAnswer: (name: string, value: THmisProgramAnswer) => void;
  disabled: boolean;
};

type TFormItem =
  | { kind: 'section'; field: HmisDirectScreenField }
  | { kind: 'field'; field: HmisDirectScreenField };

export function ProgramScreenFieldsHmis(props: TProps) {
  const { fields, emptyValues, answers, onAnswer, disabled } = props;
  const values = { ...emptyValues, ...answers };
  const items: TFormItem[] = [];
  let section: HmisDirectScreenField | null = null;

  for (const field of fields) {
    if (field.type === 2) {
      section =
        !field.hidden &&
        evaluateConstraintCondition(field.constraintConditions, values)
          ? field
          : null;
      continue;
    }

    if (
      field.type !== 1 ||
      !field.field?.name?.trim() ||
      !isScreenFieldVisible(field, values)
    ) {
      continue;
    }

    if (section) {
      items.push({ kind: 'section', field: section });
      section = null;
    }

    items.push({ kind: 'field', field });
  }

  const renderField = (field: HmisDirectScreenField) => {
    const name = field.field?.name?.trim();
    if (!name) return null;

    const kind = fieldKind(field);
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
            disabled={disabled}
            onChange={(next) => onAnswer(name, next ?? null)}
            onClear={() => onAnswer(name, null)}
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
            onChange={(date) => onAnswer(name, date ?? null)}
            onDelete={() => onAnswer(name, null)}
            disabled={disabled}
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
              if (!disabled) onAnswer(name, !isCheckedValue(value));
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
          onChangeText={(next) => onAnswer(name, next)}
          placeholder={help}
          disabled={disabled}
          keyboardType={kind === 'number' ? 'numeric' : 'default'}
          testID={`program-field-${name}`}
        />
      </View>
    );
  };

  return (
    <>
      {items.map((item) =>
        item.kind === 'section' ? (
          <TextBold
            key={`section-${item.field.id}`}
            size="sm"
            style={styles.section}
          >
            {item.field.display_name}
          </TextBold>
        ) : (
          renderField(item.field)
        ),
      )}
    </>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacings.xxs },
  section: { marginTop: Spacings.sm },
});
