import { describe, expect, it, vi } from 'vitest';
import {
  emptySubmitStateHmis,
  submitCreateNoteHmis,
  type TSubmitCreateNoteHmisStep,
} from './submitCreateNoteHmis';

const step = (
  key: string,
  run: (noteHmisId: string) => Promise<void>,
): TSubmitCreateNoteHmisStep => ({ key, run });

describe('submitCreateNoteHmis', () => {
  it('creates the note once and then runs every step against its id', async () => {
    const state = emptySubmitStateHmis();
    const createNote = vi.fn().mockResolvedValue('note-1');
    const order: string[] = [];
    const onSaved = vi.fn();

    await submitCreateNoteHmis({
      state,
      createNote,
      steps: [
        step('location', async (id) => {
          order.push(`location:${id}`);
        }),
        step('tasks', async (id) => {
          order.push(`tasks:${id}`);
        }),
        step('services-provided', async (id) => {
          order.push(`services:${id}`);
        }),
      ],
      onSaved,
    });

    expect(createNote).toHaveBeenCalledTimes(1);
    expect(order).toEqual([
      'location:note-1',
      'tasks:note-1',
      'services:note-1',
    ]);
    expect(state.applied).toEqual({
      location: true,
      tasks: true,
      'services-provided': true,
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('replays only the failed step on retry, without creating a second note', async () => {
    const state = emptySubmitStateHmis();
    const createNote = vi.fn().mockResolvedValue('note-1');
    const locationRun = vi
      .fn()
      .mockRejectedValueOnce(new Error('Clarity said no'))
      .mockResolvedValueOnce(undefined);
    const tasksRun = vi.fn().mockResolvedValue(undefined);
    const onSaved = vi.fn();

    const steps = [step('location', locationRun), step('tasks', tasksRun)];

    await expect(
      submitCreateNoteHmis({ state, createNote, steps, onSaved }),
    ).rejects.toThrow('Clarity said no');

    expect(state.noteHmisId).toBe('note-1');
    expect(state.applied).toEqual({});
    expect(tasksRun).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();

    await submitCreateNoteHmis({ state, createNote, steps, onSaved });

    // The note already exists in Clarity, so the retry must not create another.
    expect(createNote).toHaveBeenCalledTimes(1);
    expect(locationRun).toHaveBeenCalledTimes(2);
    expect(tasksRun).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('marks a step finished only after its request resolves', async () => {
    const state = emptySubmitStateHmis();
    let appliedDuringRun: boolean | undefined;

    await submitCreateNoteHmis({
      state,
      createNote: async () => 'note-1',
      steps: [
        step('tasks', async () => {
          appliedDuringRun = state.applied.tasks;
        }),
      ],
      onSaved: () => undefined,
    });

    expect(appliedDuringRun).toBeUndefined();
    expect(state.applied.tasks).toBe(true);
  });

  it('does not report a save when a step fails', async () => {
    const onSaved = vi.fn();

    await expect(
      submitCreateNoteHmis({
        state: emptySubmitStateHmis(),
        createNote: async () => 'note-1',
        steps: [
          step('location', async () => {
            throw new Error('network');
          }),
        ],
        onSaved,
      }),
    ).rejects.toThrow('network');

    expect(onSaved).not.toHaveBeenCalled();
  });
});
