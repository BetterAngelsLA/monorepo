import { clientSearchTermHmis } from './clientSearchTermHmis';

describe('clientSearchTermHmis', () => {
  it('uses the default list for empty or one-character searches', () => {
    expect(clientSearchTermHmis('')).toBe('');
    expect(clientSearchTermHmis('  ')).toBe('');
    expect(clientSearchTermHmis('q')).toBe('');
  });

  it('searches from two characters and trims surrounding whitespace', () => {
    expect(clientSearchTermHmis('qa')).toBe('qa');
    expect(clientSearchTermHmis('  qa  ')).toBe('qa');
  });
});
