import { hasStartedHmis } from './hasStartedHmis';

// Sep 28 2026, 15:30 local — all expectations are relative to this.
const NOW = new Date(2026, 8, 28, 15, 30);

describe('hasStartedHmis', () => {
  it('returns true for past dates and the current calendar day', () => {
    expect(hasStartedHmis('2026-09-28', NOW)).toBe(true);
    // Clarity includes a time part on some dates — same calendar day counts.
    expect(hasStartedHmis('2026-09-28 00:00:00', NOW)).toBe(true);
    expect(hasStartedHmis('2026-01-15', NOW)).toBe(true);
  });

  it('starts today even when the timestamp is later today', () => {
    // 23:00 today is in the future as an instant but the same calendar day —
    // this is the case that tells calendar-day math from a plain `date <= now`.
    expect(hasStartedHmis('2026-09-28 23:00:00', NOW)).toBe(true);
  });

  it('returns false for future dates', () => {
    expect(hasStartedHmis('2026-09-29', NOW)).toBe(false);
    expect(hasStartedHmis('2026-10-05', NOW)).toBe(false);
  });

  it('returns false for missing or unparseable values', () => {
    expect(hasStartedHmis(null, NOW)).toBe(false);
    expect(hasStartedHmis(undefined, NOW)).toBe(false);
    expect(hasStartedHmis('not a date', NOW)).toBe(false);
  });
});
