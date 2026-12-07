import type { HmisDirectScreenField } from '../api/types';
import {
  buildHmisEnrolmentPayload,
  evaluateConstraintCondition,
  fieldIsRequired,
  isScreenFieldVisible,
  optionPayloadValue,
} from './programFormHmis';

const field = (
  overrides: Partial<HmisDirectScreenField> &
    Pick<HmisDirectScreenField, 'id' | 'type' | 'display_name'>,
): HmisDirectScreenField => ({
  check: 0,
  hidden: 0,
  sort: 1,
  field: { name: `field_${overrides.id}`, ref_field_type: 1 },
  options: [],
  ...overrides,
});

const programDate = field({
  id: 1,
  type: 1,
  display_name: 'Project Start Date',
  check: 2,
  field: { name: 'program_date', ref_field_type: 4 },
});

const priorResidence = field({
  id: 2,
  type: 1,
  display_name: 'Type of Residence',
  check: 2,
  field: { name: 'prior_residence', ref_field_type: 8 },
  options: [
    { id: 1, value_name: 'Select', code: '' },
    {
      id: 2,
      value_name: 'Place not meant for habitation',
      code: '116',
    },
  ],
});

const chronicTimes = field({
  id: 3,
  type: 1,
  display_name: 'Number of times',
  field: { name: 'chronic_2', ref_field_type: 8 },
  options: [
    { id: 3, value_name: 'Select', code: '' },
    { id: 4, value_name: 'One Time', code: '1' },
  ],
  constraintConditions:
    "isEqualCondition('client_hoh_or_adult','1') && (isEqualCondition('prior_residence','116') || isEqualCondition('prior_residence','101'))",
});

describe('evaluateConstraintCondition', () => {
  it('evaluates equality, inequality and numeric comparisons', () => {
    const values = { age: 18, client_hoh_or_adult: 1, prior_residence: 116 };

    expect(
      evaluateConstraintCondition("isGreaterCondition('age','17')", values),
    ).toBe(true);
    expect(
      evaluateConstraintCondition(
        "isEqualCondition('client_hoh_or_adult','1')",
        values,
      ),
    ).toBe(true);
    expect(
      evaluateConstraintCondition(
        "isNotEqualCondition('prior_residence','101')",
        values,
      ),
    ).toBe(true);
    expect(
      evaluateConstraintCondition("isLessCondition('age','18')", values),
    ).toBe(false);
  });

  it('evaluates &&, || and parentheses', () => {
    const values = { client_hoh_or_adult: 1, prior_residence: 116 };

    expect(
      evaluateConstraintCondition(
        "isEqualCondition('client_hoh_or_adult','1') && (isEqualCondition('prior_residence','116') || isEqualCondition('prior_residence','101'))",
        values,
      ),
    ).toBe(true);
    expect(
      evaluateConstraintCondition(
        "isEqualCondition('client_hoh_or_adult','1') && isEqualCondition('prior_residence','101')",
        values,
      ),
    ).toBe(false);
  });
});

describe('isScreenFieldVisible', () => {
  it('hides a conditional field until its condition is met', () => {
    const values: Record<string, unknown> = {
      client_hoh_or_adult: 1,
      prior_residence: null,
    };

    expect(isScreenFieldVisible(chronicTimes, values)).toBe(false);

    values.prior_residence = 116;

    expect(isScreenFieldVisible(chronicTimes, values)).toBe(true);
  });

  it('compares checkbox and date values the way Clarity writes them', () => {
    const checkbox = field({
      id: 9,
      type: 1,
      display_name: 'Checkbox dependent',
      constraintConditions: "isEqualCondition('health_insurance','1')",
    });
    const dateField = field({
      id: 10,
      type: 1,
      display_name: 'Date dependent',
      constraintConditions: "isEqualCondition('move_in_date','2026-12-01')",
    });

    expect(isScreenFieldVisible(checkbox, { health_insurance: true })).toBe(
      true,
    );
    expect(isScreenFieldVisible(checkbox, { health_insurance: false })).toBe(
      false,
    );
    expect(
      isScreenFieldVisible(dateField, {
        move_in_date: new Date(2026, 11, 1),
      }),
    ).toBe(true);
  });

  it('hides read-only computed fields', () => {
    expect(
      isScreenFieldVisible(
        field({ id: 7, type: 1, display_name: 'Total', readonly: 1 }),
        {},
      ),
    ).toBe(false);
  });

  it('hides headers, markers and blank names', () => {
    expect(
      isScreenFieldVisible(
        field({ id: 4, type: 2, display_name: 'Header' }),
        {},
      ),
    ).toBe(false);
    expect(
      isScreenFieldVisible(
        field({
          id: 5,
          type: 1,
          display_name: 'Marker',
          field: { name: 'program_hh_marker', ref_field_type: 9 },
        }),
        {},
      ),
    ).toBe(false);
  });
});

describe('optionPayloadValue', () => {
  it('turns numeric codes into numbers and keeps other codes as strings', () => {
    expect(optionPayloadValue({ id: 1, value_name: 'Yes', code: '1' })).toBe(1);
    expect(
      optionPayloadValue({ id: 2, value_name: 'CoC', code: 'Default' }),
    ).toBe('Default');
  });
});

describe('buildHmisEnrolmentPayload', () => {
  const emptyScreenValues = {
    program_date: '2026-12-07',
    program_hh_marker: 1,
    program_type_marker: 7,
    client_hoh_or_adult: 1,
  };

  it('merges answers into the empty record and computes disabled fields', () => {
    const payload = buildHmisEnrolmentPayload({
      programId: 11,
      screenFields: [programDate, priorResidence, chronicTimes],
      emptyScreenValues,
      answers: {
        prior_residence: '116',
        chronic_2: '1',
      },
    });

    expect(payload.programId).toBe(11);
    expect(payload.screenValues.program_date).toBe('2026-12-07');
    expect(payload.screenValues.prior_residence).toBe(116);
    expect(payload.screenValues.chronic_2).toBe(1);
    expect(payload.bed_assignment_id).toBeNull();
    expect(payload.familyMembersBeds).toEqual({});
    expect(payload.InitialOccupancyForm).toEqual({ startDate: null });

    const disabled = JSON.parse(String(payload.screenValues.disabledFields));
    expect(disabled).not.toContain('program_date');
    expect(disabled).not.toContain('prior_residence');
    expect(disabled).not.toContain('chronic_2');
  });

  it('keeps a statically hidden field at its seeded value', () => {
    const hidden = field({
      id: 11,
      type: 1,
      display_name: 'Hidden seed',
      hidden: 1,
      field: { name: 'enrollment_coc', ref_field_type: 10 },
    });

    const payload = buildHmisEnrolmentPayload({
      programId: 11,
      screenFields: [programDate, hidden],
      emptyScreenValues: {
        program_date: '2026-12-07',
        enrollment_coc: 'Default',
      },
      answers: {},
    });

    expect(payload.screenValues.enrollment_coc).toBe('Default');
    const disabled = JSON.parse(String(payload.screenValues.disabledFields));
    expect(disabled).toContain('enrollment_coc');
  });

  it("writes a cleared prefilled field instead of leaving Clarity's seed", () => {
    const moveIn = field({
      id: 8,
      type: 1,
      display_name: 'Housing Move-In Date',
      field: { name: 'move_in_date', ref_field_type: 4 },
    });

    const payload = buildHmisEnrolmentPayload({
      programId: 11,
      screenFields: [programDate, moveIn],
      emptyScreenValues: {
        program_date: '2026-12-07',
        move_in_date: '2026-11-01',
      },
      answers: { move_in_date: null },
    });

    expect(payload.screenValues.move_in_date).toBeNull();
  });

  it('clears an answer when its field becomes hidden', () => {
    const payload = buildHmisEnrolmentPayload({
      programId: 11,
      screenFields: [programDate, priorResidence, chronicTimes],
      emptyScreenValues: { ...emptyScreenValues, client_hoh_or_adult: 0 },
      answers: { prior_residence: '116', chronic_2: '1' },
    });

    expect(payload.screenValues.chronic_2).toBeNull();
    const disabled = JSON.parse(String(payload.screenValues.disabledFields));
    expect(disabled).toContain('chronic_2');
  });

  it('marks a conditioned field disabled while its condition is false', () => {
    const payload = buildHmisEnrolmentPayload({
      programId: 11,
      screenFields: [programDate, priorResidence, chronicTimes],
      emptyScreenValues: { ...emptyScreenValues, client_hoh_or_adult: 0 },
      answers: { prior_residence: '116' },
    });

    const disabled = JSON.parse(String(payload.screenValues.disabledFields));
    expect(disabled).toContain('chronic_2');
  });

  it('rejects a missing required visible field', () => {
    expect(() =>
      buildHmisEnrolmentPayload({
        programId: 11,
        screenFields: [programDate, priorResidence],
        emptyScreenValues: {},
        answers: {},
      }),
    ).toThrow('Project Start Date is required.');
  });
});

describe('fieldIsRequired', () => {
  it('maps check 2 to required and check 1 to recommended', () => {
    expect(fieldIsRequired(programDate)).toBe(true);
    expect(
      fieldIsRequired(
        field({ id: 6, type: 1, display_name: 'Move-in', check: 1 }),
      ),
    ).toBe(false);
  });
});
