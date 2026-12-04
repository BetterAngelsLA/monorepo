import { redactVariables } from './loggerLink';

describe('redactVariables', () => {
  it('replaces the HMIS cookie header with a placeholder', () => {
    expect(
      redactVariables({ cookies: 'session=abc; YII-XSRF-TOKEN=def' })
    ).toEqual({ cookies: '[redacted]' });
  });

  it('leaves every other variable untouched', () => {
    const variables = { id: '12', search: 'Dav', data: { firstName: 'Dav' } };

    expect(redactVariables(variables)).toEqual(variables);
  });

  it('passes an absent variable map through', () => {
    expect(redactVariables(undefined)).toBeUndefined();
  });

  it('does not mutate the caller’s object', () => {
    const variables = { cookies: 'session=abc', id: '12' };
    redactVariables(variables);

    expect(variables.cookies).toBe('session=abc');
  });
});
