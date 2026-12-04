import { buildCreateNoteBodyHmis } from './buildCreateNoteBodyHmis';

const fields = {
  title: 'QA note',
  note: 'Body',
  date: '2026-12-04',
};

describe('buildCreateNoteBodyHmis', () => {
  it('sends the date as Clarity accepts it', () => {
    // Clarity rejects `MM/dd/yyyy` with "Date: is not a date!".
    expect(buildCreateNoteBodyHmis(fields).date).toBe('2026-12-04');
  });

  it('carries the enrollment id when the note is program-scoped', () => {
    expect(buildCreateNoteBodyHmis(fields, '42').ref_client_program).toBe('42');
  });

  it('sends null for a note with no program', () => {
    expect(buildCreateNoteBodyHmis(fields).ref_client_program).toBeNull();
  });
});
