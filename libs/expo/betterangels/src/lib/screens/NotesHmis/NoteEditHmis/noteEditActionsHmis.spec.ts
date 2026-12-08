import { describe, expect, it, vi } from 'vitest';
import {
  buildUpdateNoteBodyHmis,
  deleteNoteWithUnlinkHmis,
} from './noteEditActionsHmis';

describe('buildUpdateNoteBodyHmis', () => {
  const base = {
    title: 'Check in',
    date: '2026-12-01',
    refClientProgram: null,
  };

  it('sends Clarity its own HTML back when the text did not change', () => {
    const body = buildUpdateNoteBodyHmis({
      ...base,
      originalBody:
        '<p class="note"><strong>Met</strong> at the shelter.</p><p>Second paragraph.</p>',
      noteText:
        '<p><strong>Met</strong> at the shelter.</p><p>Second paragraph.</p>',
    });

    expect(body.clientNote.note).toBe(
      '<p class="note"><strong>Met</strong> at the shelter.</p><p>Second paragraph.</p>',
    );
  });

  it('rebuilds an edited body as block markup', () => {
    const body = buildUpdateNoteBodyHmis({
      ...base,
      originalBody: '<p>Old body.</p>',
      noteText: '<p>New first paragraph.</p><p>New second.</p>',
    });

    expect(body.clientNote.note).toBe(
      '<p>New first paragraph.</p><p>New second.</p>',
    );
  });

  it('escapes an edited body so typed markup stays text', () => {
    const body = buildUpdateNoteBodyHmis({
      ...base,
      originalBody: '<p>Old.</p>',
      noteText: '<p>R&amp;D &lt;3</p>',
    });

    expect(body.clientNote.note).toBe('<p>R&amp;D &lt;3</p>');
  });

  it('round-trips the program so a save cannot clear it', () => {
    const body = buildUpdateNoteBodyHmis({
      ...base,
      originalBody: '<p>Body.</p>',
      noteText: 'Body.',
      refClientProgram: 7,
    });

    expect(body.clientNote.ref_client_program).toBe(7);
  });

  it('omits the program when Clarity did not return one', () => {
    const body = buildUpdateNoteBodyHmis({
      ...base,
      originalBody: '<p>Body.</p>',
      noteText: 'Body.',
      refClientProgram: null,
    });

    expect(body.clientNote).not.toHaveProperty('ref_client_program');
  });

  it('keeps the date Clarity already had', () => {
    const body = buildUpdateNoteBodyHmis({
      ...base,
      originalBody: null,
      noteText: 'Body.',
      date: null,
    });

    expect(body.clientNote.date).toBeNull();
  });
});

describe('deleteNoteWithUnlinkHmis', () => {
  it('unlinks and then leaves the screen', async () => {
    const unlink = vi.fn().mockResolvedValue(undefined);
    const onDeleted = vi.fn();

    await deleteNoteWithUnlinkHmis({
      deleteNote: vi.fn().mockResolvedValue(undefined),
      unlink,
      onDeleted,
    });

    expect(unlink).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('still leaves the screen when the unlink fails', async () => {
    // The note is gone from Clarity; stranding the user on a screen for it is
    // worse than an orphaned linkage row.
    const onDeleted = vi.fn();

    await deleteNoteWithUnlinkHmis({
      deleteNote: vi.fn().mockResolvedValue(undefined),
      unlink: vi.fn().mockRejectedValue(new Error('graphql')),
      onDeleted,
    });

    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('does not unlink or navigate when the delete itself fails', async () => {
    const unlink = vi.fn();
    const onDeleted = vi.fn();

    await expect(
      deleteNoteWithUnlinkHmis({
        deleteNote: vi.fn().mockRejectedValue(new Error('401')),
        unlink,
        onDeleted,
      }),
    ).rejects.toThrow('401');

    expect(unlink).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
