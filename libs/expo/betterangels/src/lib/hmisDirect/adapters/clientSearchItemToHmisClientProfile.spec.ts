import { vi } from 'vitest';
import { clientSearchItemToHmisClientProfile } from './clientSearchItemToHmisClientProfile';

const itemFor = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 32,
    first_name: 'Dav',
    last_name: 'Test',
    ...overrides,
  }) as never;

describe('clientSearchItemToHmisClientProfile', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('marks whether Clarity has a photo', () => {
    expect(
      clientSearchItemToHmisClientProfile(itemFor({ image: 1 })).hasPhoto,
    ).toBe(true);
    expect(
      clientSearchItemToHmisClientProfile(itemFor({ image: null })).hasPhoto,
    ).toBe(false);
  });

  it("prefers Clarity's age when it is present", () => {
    const client = clientSearchItemToHmisClientProfile(
      itemFor({ age: 41, birth_date: '1985-01-01' }),
    );

    expect(client.age).toBe(41);
  });
  it('derives the age when Clarity omits it', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 3));

    const client = clientSearchItemToHmisClientProfile(
      itemFor({ birth_date: '2000-06-15' }),
    );

    expect(client.age).toBe(26);
  });

  it('counts a birthday that has not been reached yet as one year younger', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 5, 1));

    const client = clientSearchItemToHmisClientProfile(
      itemFor({ birth_date: '2000-06-15' }),
    );

    expect(client.age).toBe(25);
  });

  it('counts the birthday itself as the new age', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 5, 15));

    const client = clientSearchItemToHmisClientProfile(
      itemFor({ birth_date: '2000-06-15' }),
    );

    expect(client.age).toBe(26);
  });

  it('has no age without a birth date', () => {
    const client = clientSearchItemToHmisClientProfile(itemFor());

    expect(client.age).toBeNull();
  });

  it('does not report a negative age for a future birth date', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 0, 1));

    const client = clientSearchItemToHmisClientProfile(
      itemFor({ birth_date: '2030-01-01' }),
    );

    expect(client.age).toBeNull();
  });

  it('derives the age from the dob column when birth_date is absent', () => {
    vi.useFakeTimers().setSystemTime(new Date(2026, 11, 3));

    const client = clientSearchItemToHmisClientProfile(
      itemFor({ dob: '2000-06-15' }),
    );

    expect(client.age).toBe(26);
    expect(client.birthDate).toBe('2000-06-15');
  });

  it('maps the Clarity id onto both id fields the card reads', () => {
    const client = clientSearchItemToHmisClientProfile(itemFor());

    expect(client.id).toBe('32');
    expect(client.hmisId).toBe('32');
  });

  it('maps the suffix ordinal from a search row', () => {
    const client = clientSearchItemToHmisClientProfile(
      itemFor({ name_suffix: 1 }),
    );

    expect(client.nameSuffix).toBe('JR');
  });

  it('accepts a suffix label when the host returns one', () => {
    const client = clientSearchItemToHmisClientProfile(
      itemFor({ name_suffix: 'SR' }),
    );

    expect(client.nameSuffix).toBe('SR');
  });

  it('leaves the suffix unset when Clarity omits it', () => {
    const client = clientSearchItemToHmisClientProfile(itemFor());

    expect(client.nameSuffix).toBeNull();
  });
});
