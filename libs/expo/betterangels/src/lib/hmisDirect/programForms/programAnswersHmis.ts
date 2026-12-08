import type { HmisDirectScreenField } from '../api/types';
import {
  fieldKind,
  submittableFieldName,
  type THmisProgramAnswer,
} from './programFormHmis';

export const isCheckedValue = (value: unknown): boolean =>
  value === true || value === 1 || value === '1';

/**
 * Coerce a Clarity-seeded value into the answer shape the form controls use.
 *
 * `undefined` means "no seed"; `null` means "Clarity seeded an explicitly
 * cleared value", which must survive into the payload as null.
 */
export const answerFromClarity = (
  field: HmisDirectScreenField,
  value: unknown,
): THmisProgramAnswer | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === '') {
    return null;
  }

  switch (fieldKind(field)) {
    case 'date': {
      const raw = String(value);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T00:00:00`)
        : new Date(raw);

      return Number.isNaN(date.getTime()) ? undefined : date;
    }
    case 'checkbox':
      return isCheckedValue(value);
    case 'number':
      return Number(value);
    case 'select':
      return String(value);
    default:
      return String(value);
  }
};

export const initialAnswers = (
  fields: HmisDirectScreenField[],
  values: Record<string, unknown>,
): Record<string, THmisProgramAnswer | undefined> => {
  const answers: Record<string, THmisProgramAnswer | undefined> = {};

  for (const field of fields) {
    const name = submittableFieldName(field);

    if (!name || field.hidden || field.readonly) {
      continue;
    }

    const answer = answerFromClarity(field, values[name]);

    if (answer !== undefined) {
      answers[name] = answer;
    }
  }

  return answers;
};
