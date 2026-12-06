import type { TClientProgramEnrolmentHmisDirect } from '../api';
import { HUD_NOT_COLLECTED } from './constantsHmis';

/** The program every new client is enrolled into. */
export const DEFAULT_PROGRAM_HMIS_ID = 2;

/**
 * The enrolment every new client gets.
 *
 * Clarity requires answers to the program's headers on enrolment; every one is
 * "data not collected", which is what the retired bridge sent. The date is the
 * sandbox's default program start, kept so the enrolment is not future-dated.
 */
export function createDefaultProgramEnrolmentHmis(): TClientProgramEnrolmentHmisDirect {
  return {
    programId: DEFAULT_PROGRAM_HMIS_ID,
    sex: HUD_NOT_COLLECTED,
    screenValues: {
      disabled: HUD_NOT_COLLECTED,
      enrollment_coc: 'Default',
      health_chronic: HUD_NOT_COLLECTED,
      health_dev_disability: HUD_NOT_COLLECTED,
      health_hiv: HUD_NOT_COLLECTED,
      health_insurance: HUD_NOT_COLLECTED,
      health_mental: HUD_NOT_COLLECTED,
      health_phys_disability: HUD_NOT_COLLECTED,
      health_substance_abuse: HUD_NOT_COLLECTED,
      program_date: '2001-01-01',
    },
  };
}
