import { formatLogUrl } from './formatLogUrl';

describe('formatLogUrl', () => {
  it('keeps the path', () => {
    expect(formatLogUrl('https://hmis.example.com/api1/clients/12')).toBe(
      'https://hmis.example.com/api1/clients/12'
    );
  });

  it('drops the query string, so a searched name is never logged', () => {
    expect(
      formatLogUrl('https://hmis.example.com/api1/clients/long?search=Smith')
    ).toBe('https://hmis.example.com/api1/clients/long');
  });

  it('drops encoded query strings too', () => {
    expect(
      formatLogUrl(
        'https://hmis.example.com/api1/clients?fields=*,id,screenValues.*'
      )
    ).toBe('https://hmis.example.com/api1/clients');
  });

  it('decodes an encoded path', () => {
    expect(formatLogUrl('https://hmis.example.com/api1/a%20b')).toBe(
      'https://hmis.example.com/api1/a b'
    );
  });

  it('survives a malformed escape', () => {
    expect(formatLogUrl('https://hmis.example.com/api1/%E0%A4%A')).toBe(
      'https://hmis.example.com/api1/%E0%A4%A'
    );
  });
});
