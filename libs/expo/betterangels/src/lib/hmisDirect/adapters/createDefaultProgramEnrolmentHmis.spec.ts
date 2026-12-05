import {
  DEFAULT_PROGRAM_HMIS_ID,
  createDefaultProgramEnrolmentHmis,
} from './createDefaultProgramEnrolmentHmis';

describe('createDefaultProgramEnrolmentHmis', () => {
  it('enrols in the default program without collecting an answer to a header', () => {
    const payload = createDefaultProgramEnrolmentHmis();

    expect(payload.programId).toBe(DEFAULT_PROGRAM_HMIS_ID);
    expect(payload.sex).toBe(99);
    expect(payload.screenValues).toMatchObject({
      disabled: 99,
      health_hiv: 99,
      health_mental: 99,
      enrollment_coc: 'Default',
    });
  });
});
