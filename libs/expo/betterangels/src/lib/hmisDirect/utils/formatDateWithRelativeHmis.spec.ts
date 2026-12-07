import { formatDateWithRelativeHmis } from './formatDateWithRelativeHmis';

// Sep 30 2026, 15:30 local — all expectations are relative to this.
const NOW = new Date(2026, 8, 30, 15, 30);

describe('formatDateWithRelativeHmis', () => {
  it('appends the humanized relative time to the formatted date', () => {
    expect(formatDateWithRelativeHmis('2026-09-28', NOW)).toBe(
      '09/28/2026 (2 days ago)',
    );
    expect(formatDateWithRelativeHmis('2026-09-29', NOW)).toBe(
      '09/29/2026 (yesterday)',
    );
    expect(formatDateWithRelativeHmis('2026-09-30', NOW)).toBe(
      '09/30/2026 (today)',
    );
  });

  it('formats dates with a time part by their calendar day', () => {
    expect(formatDateWithRelativeHmis('2026-09-20 00:00:00', NOW)).toBe(
      '09/20/2026 (1 week ago)',
    );
  });

  it('treats a late timestamp today as today, not as elapsed hours', () => {
    // NOW is 15:30; 23:00 is seven and a half hours in the future, so an
    // elapsed-hours implementation would call it anything but "today".
    expect(formatDateWithRelativeHmis('2026-09-30 23:00:00', NOW)).toBe(
      '09/30/2026 (today)',
    );
  });

  it('falls back to the raw value when the date cannot be parsed', () => {
    expect(formatDateWithRelativeHmis('not a date', NOW)).toBe(
      'not a date',
    );
  });
});
