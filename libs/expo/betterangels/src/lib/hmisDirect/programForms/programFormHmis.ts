import { format } from 'date-fns';
import type {
  HmisDirectScreenField,
  HmisDirectScreenOption,
} from '../api/types';

export type THmisProgramAnswer = string | number | boolean | Date | null;

export type THmisEnrolmentPayload = {
  programId: number;
  bed_assignment_id: null;
  familyMembersBeds: Record<string, unknown>;
  screenValues: Record<string, unknown>;
  InitialOccupancyForm: { startDate: null };
};

export type THmisFieldKind = 'text' | 'number' | 'date' | 'select' | 'checkbox';

const SCREEN_FIELD_TYPE_INPUT = 1;
const REF_FIELD_TYPE_DATE = 4;
const REF_FIELD_TYPE_NUMBER = 5;
const REF_FIELD_TYPE_CHECKBOX = 6;
const REF_FIELD_TYPE_SELECT = 8;
const REF_FIELD_TYPE_PICKLIST = 10;
const REF_FIELD_TYPE_COMPUTED = 9;

const fieldName = (field: HmisDirectScreenField): string | null => {
  const name = field.field?.name?.trim();

  return name && name !== ' ' ? name : null;
};

/**
 * The one definition of a field Clarity accepts as form input. Visibility
 * layers hidden/readonly on top; the answer and disabled-field loops use this
 * same predicate.
 */
export const submittableFieldName = (
  field: HmisDirectScreenField,
): string | null => {
  const name = fieldName(field);

  if (
    !name ||
    field.type !== SCREEN_FIELD_TYPE_INPUT ||
    field.field?.ref_field_type === REF_FIELD_TYPE_COMPUTED
  ) {
    return null;
  }

  return name;
};

/** The picklist value Clarity expects for a raw code, preserving non-numeric codes. */
export function codePayloadValue(code: string): unknown {
  if (code === '') {
    return null;
  }

  const numeric = Number(code);

  return Number.isFinite(numeric) && String(numeric) === code ? numeric : code;
}

export function optionPayloadValue(option: HmisDirectScreenOption): unknown {
  return codePayloadValue(option.code);
}

export function fieldKind(field: HmisDirectScreenField): THmisFieldKind {
  switch (field.field?.ref_field_type) {
    case REF_FIELD_TYPE_DATE:
      return 'date';
    case REF_FIELD_TYPE_NUMBER:
      return 'number';
    case REF_FIELD_TYPE_CHECKBOX:
      return 'checkbox';
    case REF_FIELD_TYPE_SELECT:
    case REF_FIELD_TYPE_PICKLIST:
      return 'select';
    default:
      return 'text';
  }
}

export function fieldLabel(field: HmisDirectScreenField): string {
  return field.display_name?.trim() || fieldName(field) || 'Field';
}

export function fieldIsRequired(field: HmisDirectScreenField): boolean {
  return field.check === 2;
}

/** `check` 1 is Clarity's "recommended", shown without the required marker. */
export function fieldIsRecommended(field: HmisDirectScreenField): boolean {
  return field.check === 1;
}

const stringValue = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (value === true) return '1';
  if (value === false) return '0';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : format(value, 'yyyy-MM-dd');
  }

  return String(value);
};

function conditionFunctionMatches(
  fn: string,
  left: string,
  right: string,
  values: Record<string, unknown>,
): boolean {
  const actual = stringValue(values[left]);
  const expected = right;

  const hasValue =
    values[left] !== null && values[left] !== undefined && values[left] !== '';

  switch (fn) {
    case 'isEqualCondition':
      // Equality keeps the empty-string branch: Clarity uses
      // isEqualCondition('field','') to show a field while an optional
      // picklist/checkbox is still empty. A false checkbox is normalized to
      // '0' above, so it matches an explicit '0' gate, not the empty one.
      return actual === expected;
    case 'isNotEqualCondition':
      // A missing answer must not satisfy a "not equal" gate; otherwise every
      // field conditioned on an unanswered question renders for the client.
      return hasValue && actual !== expected;
    case 'isGreaterCondition':
      return hasValue && Number(actual) > Number(expected);
    case 'isLessCondition':
      return hasValue && Number(actual) < Number(expected);
    default:
      return false;
  }
}

/**
 * Clarity stores visibility as a small boolean expression, e.g.
 * `isEqualCondition('health_physical','1') && (isEqualCondition('age','17') || ...)`.
 * This evaluates only the four operators the screens use.
 */
export function evaluateConstraintCondition(
  expression: string | null | undefined,
  values: Record<string, unknown>,
): boolean {
  if (!expression) {
    return true;
  }

  let reduced = expression;

  // Replace each function call with true/false until only boolean operators
  // remain. The screens do not nest function calls.
  const callPattern =
    /(is[A-Za-z]+Condition)\(\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/;

  while (callPattern.test(reduced)) {
    reduced = reduced.replace(
      callPattern,
      (_match, fn: string, left: string, right: string) =>
        conditionFunctionMatches(fn, left, right, values) ? 'true' : 'false',
    );
  }

  if (!/^[\s()!&|truefals]+$/.test(reduced)) {
    // An expression we do not understand is treated as visible: hiding a
    // field the worker needs is worse than showing an extra one.
    return true;
  }

  const tokens = reduced
    .replace(/\(/g, ' ( ')
    .replace(/\)/g, ' ) ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let index = 0;

  const peek = () => tokens[index];
  const take = () => tokens[index++];

  const parsePrimary = (): boolean => {
    const token = take();

    if (token === 'true') return true;
    if (token === 'false') return false;
    if (token === '(') {
      const value = parseOr();
      take(); // ')'
      return value;
    }

    return true;
  };

  const parseUnary = (): boolean => {
    if (peek() === '!') {
      take();
      return !parseUnary();
    }

    return parsePrimary();
  };

  const parseAnd = (): boolean => {
    let value = parseUnary();

    while (peek() === '&&') {
      take();
      const right = parseUnary();
      value = value && right;
    }

    return value;
  };

  const parseOr = (): boolean => {
    let value = parseAnd();

    while (peek() === '||') {
      take();
      const right = parseAnd();
      value = value || right;
    }

    return value;
  };

  try {
    return parseOr();
  } catch {
    return true;
  }
}

/**
 * Whether Clarity's own form would show this input for the current values.
 * Sections and messages are handled separately by the renderer.
 */
export function isScreenFieldVisible(
  field: HmisDirectScreenField,
  values: Record<string, unknown>,
): boolean {
  if (!submittableFieldName(field) || field.hidden || field.readonly) {
    return false;
  }

  return evaluateConstraintCondition(field.constraintConditions, values);
}

function answerToPayload(
  field: HmisDirectScreenField,
  answer: THmisProgramAnswer | undefined,
): unknown {
  if (answer === undefined) {
    return undefined;
  }

  // Clearing a prefilled field must write the cleared value, not leave the
  // value Clarity seeded the form with.
  if (answer === null || answer === '') {
    return null;
  }

  switch (fieldKind(field)) {
    case 'checkbox':
      return answer === true || answer === 1 || answer === '1' ? 1 : 0;
    case 'number': {
      const value = typeof answer === 'number' ? answer : Number(answer);

      if (!Number.isFinite(value)) {
        throw new Error(`${fieldLabel(field)} must be a number.`);
      }

      return value;
    }
    case 'date':
      if (answer instanceof Date) {
        if (Number.isNaN(answer.getTime())) {
          throw new Error(`${fieldLabel(field)} is not a valid date.`);
        }

        return format(answer, 'yyyy-MM-dd');
      }

      return String(answer);
    case 'select': {
      const answerValue = String(answer);
      const option =
        (field.options ?? []).find(
          (candidate) => candidate.code === answerValue,
        ) ??
        (field.options ?? []).find(
          (candidate) => candidate.value_name === answerValue,
        );

      if (!option) {
        // Clarity may seed a code no longer present in the option list (or
        // return the screen without its options expansion); submit the code
        // unchanged rather than blocking the whole enrollment.
        return codePayloadValue(String(answer));
      }

      return optionPayloadValue(option);
    }
    default:
      return String(answer);
  }
}

/**
 * Merge the worker's answers into the empty enrollment Clarity returns, then
 * compute the `disabledFields` list for every input the form is not showing.
 */
export function buildHmisEnrolmentPayload(args: {
  programId: number;
  screenFields: HmisDirectScreenField[];
  emptyScreenValues: Record<string, unknown>;
  answers: Record<string, THmisProgramAnswer | undefined>;
}): THmisEnrolmentPayload {
  const { programId, screenFields, emptyScreenValues, answers } = args;
  const screenValues: Record<string, unknown> = { ...emptyScreenValues };

  for (const field of screenFields) {
    const name = submittableFieldName(field);

    if (!name) {
      continue;
    }

    const value = answerToPayload(field, answers[name]);

    if (value !== undefined) {
      screenValues[name] = value;
    }
  }

  const disabledFields: string[] = [];

  for (const field of screenFields) {
    const name = submittableFieldName(field);

    if (!name) {
      continue;
    }

    if (!isScreenFieldVisible(field, screenValues)) {
      disabledFields.push(name);

      // A field that was answered and then hidden by a condition must not
      // submit its stale answer. Statically hidden fields are different: the
      // empty enrollment seeds them with defaults the POST expects, so leave
      // those (and Clarity-computed read-only fields) alone.
      const conditionHidden =
        !!field.constraintConditions &&
        !evaluateConstraintCondition(field.constraintConditions, screenValues);

      if (conditionHidden && !field.readonly) {
        screenValues[name] = null;
      }

      continue;
    }

    if (fieldIsRequired(field) && screenValues[name] == null) {
      throw new Error(`${fieldLabel(field)} is required.`);
    }
  }

  screenValues.disabledFields = JSON.stringify(disabledFields);

  return {
    programId,
    bed_assignment_id: null,
    familyMembersBeds: {},
    screenValues,
    InitialOccupancyForm: { startDate: null },
  };
}
