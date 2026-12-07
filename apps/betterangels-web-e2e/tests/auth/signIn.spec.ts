import { expect, test, type Route } from '@playwright/test';

/**
 * Anonymous and client-side only: nothing is submitted, so no credentials are
 * used and nothing is written to the API. Tests ony UI.
 *
 * Root redirects an unauthenticated session to `/auth` (the tabs layout's
 * `Redirect`), so specs navigate to the base URL rather than a deep link.
 */
test('an unauthenticated visitor lands on the auth screen', async ({
  page,
}) => {
  await page.goto('');

  await expect(page.getByTestId('landing-screen')).toBeVisible();
});

test('Better Angels login opens the sign-in form', async ({ page }) => {
  await page.goto('');

  await page.getByTestId('better-angels-login').click();

  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  await expect(page.getByTestId('ba-email-input')).toBeVisible();
  await expect(page.getByTestId('ba-login-submit')).toBeDisabled();
});

test('an @example.com email switches the form to password mode', async ({
  page,
}) => {
  await page.goto('');

  await page.getByTestId('better-angels-login').click();
  await page.getByTestId('ba-email-input').fill('admin@example.com');

  await expect(page.getByTestId('ba-password-input')).toBeVisible();
  await expect(page.getByTestId('ba-login-submit')).toBeDisabled();

  await page.getByTestId('ba-password-input').fill('password');
  await expect(page.getByTestId('ba-login-submit')).toBeEnabled();
});

test('non @example.com email switches the form to OTP mode', async ({
  page,
}) => {
  await page.route('**/_allauth/browser/v1/auth/code/request', stubCodeRequest);

  await page.goto('');

  await page.getByTestId('better-angels-login').click();
  await page.getByTestId('ba-email-input').fill('admin@email.com');

  await expect(page.getByTestId('ba-login-submit')).toBeVisible();
  await expect(page.getByTestId('ba-login-submit')).toBeEnabled();

  // The stubbed route answers this POST with 401, which moves the form to the OTP step.
  await page.getByTestId('ba-login-submit').click();

  await expect(page.getByTestId('ba-otp-input')).toBeVisible();
  await expect(page.getByTestId('confirm-otp-submit')).toBeDisabled();

  await page.getByTestId('ba-otp-input').fill('my-otp-code');
  await expect(page.getByTestId('confirm-otp-submit')).toBeEnabled();
});

/**
 * Stub `POST /_allauth/browser/v1/auth/code/request`.
 *
 * The real endpoint answers 401 for an unknown address (anti-enumeration), and
 * that response is what moves the form to the OTP step. Answering it here keeps
 * the run offline: a non-`@example.com` email selects the `production`
 * environment, so unstubbed the click would make a real request against
 * whichever API the build points at.
 *
 * The cross-origin shape is covered too — deployed builds call the API directly
 * — including the preflight that a JSON POST triggers.
 */
async function stubCodeRequest(route: Route) {
  const request = route.request();
  const origin = request.headers()['origin'];
  const cors: Record<string, string> = origin
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
      }
    : {};

  if (request.method() === 'OPTIONS') {
    return route.fulfill({
      status: 204,
      headers: {
        ...cors,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type',
      },
    });
  }

  return route.fulfill({
    status: 401,
    headers: { ...cors, 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
}
