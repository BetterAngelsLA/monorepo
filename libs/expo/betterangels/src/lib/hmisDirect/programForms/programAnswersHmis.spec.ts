import type { HmisDirectScreenField } from '../api/types';
import { answerFromClarity, initialAnswers } from './programAnswersHmis';

const field = (
  overrides: Partial<HmisDirectScreenField> = {},
): HmisDirectScreenField => ({
  id: 1,
  type: 1,
  display_name: 'Field',
  check: 0,
  field: { name: 'field', ref_field_type: 1 },
  options: [],
  ...overrides,
});

describe('answerFromClarity', () => {
  it('preserves absent, cleared, and numeric zero values', () => {
    const numberField = field({ field: { name: 'n', ref_field_type: 5 } });

    expect(answerFromClarity(numberField, undefined)).toBeUndefined();
    expect(answerFromClarity(numberField, null)).toBeNull();
    expect(answerFromClarity(numberField, '')).toBeNull();
    expect(answerFromClarity(numberField, 0)).toBe(0);
  });

  it('parses date-only, ISO, and localized dates without UTC drift', () => {
    const dateField = field({ field: { name: 'd', ref_field_type: 4 } });

    const dateOnly = answerFromClarity(dateField, '2026-12-07') as Date;
    expect(dateOnly.getFullYear()).toBe(2026);
    expect(dateOnly.getMonth()).toBe(11);
    expect(dateOnly.getDate()).toBe(7);

    expect(
      answerFromClarity(dateField, '2026-12-07T00:00:00-05:00'),
    ).toBeInstanceOf(Date);
    expect(answerFromClarity(dateField, '12/07/2026')).toBeInstanceOf(Date);
    expect(answerFromClarity(dateField, 'not a date')).toBeUndefined();
    expect(answerFromClarity(dateField, 123)).toBeUndefined();
    expect(answerFromClarity(dateField, true)).toBeUndefined();
  });

  it('seeds only submittable inputs', () => {
    const computed = field({
      field: { name: 'computed', ref_field_type: 9 },
    });
    const hidden = field({ hidden: 1, field: { name: 'hidden' } });
    const normal = field({ field: { name: 'normal' } });

    expect(
      initialAnswers([computed, hidden, normal], {
        computed: 'x',
        hidden: 'y',
        normal: 'z',
      }),
    ).toEqual({ normal: 'z' });

    expect(initialAnswers([normal], {})).toEqual({ normal: null });
  });
});
