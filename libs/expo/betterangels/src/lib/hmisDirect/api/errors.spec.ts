import { ErrorHmisDirect, isAuthErrorHmisDirect } from './errors';

// The shared barrel pulls in expo-router, which this test environment cannot
// load. Only the base class is needed, and `errors.ts` extends it.
vi.mock('@monorepo/expo/shared/clients', () => ({
  ErrorHmis: class ErrorHmis extends Error {
    status: number;
    constructor(message = '', status = 0) {
      super(message);
      this.status = status;
    }
  },
}));

const debugInfo = (response: string) => ({
  url: 'https://hmis.example.com/api1/clients',
  hasAuthToken: true,
  authDomain: 'hmis.example.com',
  status: 403,
  response,
});

const retried = (response: string) => {
  const error = new ErrorHmisDirect(
    'CSRF token mismatch.',
    403,
    debugInfo(response),
  );
  error.csrfRetried = true;

  return error;
};

describe('isAuthErrorHmisDirect', () => {
  it('treats a 401 as a dead session', () => {
    expect(
      isAuthErrorHmisDirect(
        new ErrorHmisDirect('gone', 401, { ...debugInfo(''), status: 401 }),
      ),
    ).toBe(true);
  });

  it('treats an unretried CSRF mismatch as a dead session', () => {
    expect(
      isAuthErrorHmisDirect(
        new ErrorHmisDirect(
          'CSRF token mismatch.',
          403,
          debugInfo('CSRF token mismatch.'),
        ),
      ),
    ).toBe(true);
  });

  it('does not sign out on a mismatch that survived the retry', () => {
    expect(isAuthErrorHmisDirect(retried('CSRF token mismatch.'))).toBe(false);
  });

  it('does not sign out on an ordinary permission 403', () => {
    expect(
      isAuthErrorHmisDirect(
        new ErrorHmisDirect(
          'Forbidden',
          403,
          debugInfo('{"message":"forbidden"}'),
        ),
      ),
    ).toBe(false);
  });

  it('ignores errors that are not ours', () => {
    expect(isAuthErrorHmisDirect(new Error('network'))).toBe(false);
  });
});
