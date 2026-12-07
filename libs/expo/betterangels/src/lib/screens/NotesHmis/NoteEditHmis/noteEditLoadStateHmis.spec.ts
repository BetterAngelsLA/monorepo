import { describe, expect, it } from 'vitest';
import { shouldBlockNoteEditHmis } from './noteEditLoadStateHmis';

describe('shouldBlockNoteEditHmis', () => {
  it('blocks the form while the first linkage read is loading', () => {
    expect(shouldBlockNoteEditHmis(undefined, true, undefined)).toBe(true);
  });

  it('blocks the form when the first linkage read failed', () => {
    expect(shouldBlockNoteEditHmis(undefined, false, new Error('boom'))).toBe(
      true,
    );
  });

  it('does not tear down a form while cached linkages refetch', () => {
    expect(
      shouldBlockNoteEditHmis({ hmisNoteLinkages: {} }, true, undefined),
    ).toBe(false);
  });

  it('does not tear down a form when a cached-linkage refetch fails', () => {
    expect(
      shouldBlockNoteEditHmis(
        { hmisNoteLinkages: {} },
        false,
        new Error('boom'),
      ),
    ).toBe(false);
  });
});
