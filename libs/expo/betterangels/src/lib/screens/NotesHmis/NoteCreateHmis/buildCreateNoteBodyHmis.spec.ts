import {
  buildCreateNoteBodyHmis,
  createdNoteIdHmis,
} from './buildCreateNoteBodyHmis';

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

describe('createdNoteIdHmis', () => {
  it('reads a top-level id', () => {
    expect(createdNoteIdHmis({ id: 703 })).toBe('703');
  });

  it('reads a namespaced id', () => {
    // Clarity wraps the note under `clientNote` on some responses.
    expect(createdNoteIdHmis({ clientNote: { id: '703' } })).toBe('703');
  });

  it('returns null when there is no id', () => {
    expect(createdNoteIdHmis({})).toBeNull();
    expect(createdNoteIdHmis(null)).toBeNull();
    expect(createdNoteIdHmis({ id: '' })).toBeNull();
  });
});
