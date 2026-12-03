import type { AnalyticsClient } from './clientContract';

/**
 * The native client's own configuration.
 *
 * The replay masks asserted below are the only thing keeping client data out of
 * a screenshot recording, and dropping one breaks no other test. Same reasoning
 * as `apps/betterangels/src/monitoring/privacy.node-test.ts` for New Relic.
 *
 * The browser half of the pair is `client.web.test.ts`; the handoff rule both
 * platforms share is `handoffIdentity.test.ts`.
 */
const posthog = vi.hoisted(() => {
  const calls: Array<{ apiKey: string; options: Record<string, unknown> }> = [];
  const registerCalls: Array<Record<string, unknown>> = [];
  const resetCalls: number[] = [];
  const state = { throwOnConstruct: false };

  /** Typed against the contract: the adapter below must keep every member. */
  class PostHogMock implements Partial<AnalyticsClient> {
    static calls = calls;
    static registerCalls = registerCalls;
    static resetCalls = resetCalls;
    static attempts = 0;

    capture = vi.fn();
    register = (properties: Record<string, unknown>) => {
      registerCalls.push(properties);
    };
    flush = vi.fn(() => Promise.resolve());
    identify = vi.fn();
    reset = () => {
      resetCalls.push(1);
    };
    getDistinctId = () => 'distinct-1';
    getSessionId = () => '018f4c0e-0000-7000-8000-000000000000';

    constructor(apiKey: string, options: Record<string, unknown>) {
      PostHogMock.attempts += 1;

      if (state.throwOnConstruct) {
        throw new Error('init failed');
      }

      calls.push({ apiKey, options });
    }
  }

  return { PostHogMock, state };
});

vi.mock('posthog-react-native', () => ({ default: posthog.PostHogMock }));

async function importClient() {
  vi.resetModules();

  return import('./client');
}

beforeEach(() => {
  posthog.PostHogMock.calls.length = 0;
  posthog.PostHogMock.registerCalls.length = 0;
  posthog.PostHogMock.resetCalls.length = 0;
  posthog.PostHogMock.attempts = 0;
  posthog.state.throwOnConstruct = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it('records screenshots only with every masking control on', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');

  const { getAnalyticsClient } = await importClient();
  expect(getAnalyticsClient()).not.toBeNull();

  const [{ options }] = posthog.PostHogMock.calls;
  const replay = options['sessionReplayConfig'] as Record<string, unknown>;

  expect(options['enableSessionReplay']).toBe(true);
  expect(replay['maskAllTextInputs']).toBe(true);
  expect(replay['maskAllImages']).toBe(true);
  // iOS system pickers: photo library, contacts.
  expect(replay['maskAllSandboxedViews']).toBe(true);
  // Console output and request paths both carry client data.
  expect(replay['captureLog']).toBe(false);
  expect(replay['captureNetworkTelemetry']).toBe(false);
  // Tap coordinates survive text masking: the keypad order is still readable.
  expect(replay['captureTouches']).toBe(false);
});

it('does not send the launch deep link with the app lifecycle events', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');

  const { getAnalyticsClient } = await importClient();
  getAnalyticsClient();

  // `betterangels://client/<id>` would put a record id in an event property.
  const [{ options }] = posthog.PostHogMock.calls;
  expect(options['captureAppLifecycleEvents']).toBe(false);
});

it('puts the common properties back after a reset', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');

  const { getAnalyticsClient } = await importClient();
  const client = getAnalyticsClient();

  posthog.PostHogMock.registerCalls.length = 0;
  client?.reset();

  // Clearing the SDK identity is the point of a reset: on a shared tablet the
  // next worker must not inherit this one's Person. Asserting only the
  // re-register would pass an adapter that never called `reset()`.
  expect(posthog.PostHogMock.resetCalls).toHaveLength(1);
  expect(posthog.PostHogMock.registerCalls).toContainEqual(
    expect.objectContaining({ environment: expect.anything() }),
  );
});

it('does not fall back to file persistence', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');

  const { getAnalyticsClient } = await importClient();
  getAnalyticsClient();

  const [{ options }] = posthog.PostHogMock.calls;
  // expo-file-system has no web build; the SDK must use the injected storage.
  expect(options['customStorage']).toBeDefined();
});

it('tags every event with the deployment it came from', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');
  // Distinctive on purpose: 'production' would also match a hardcoded default.
  vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'staging');

  const { getAnalyticsClient } = await importClient();
  getAnalyticsClient();

  expect(posthog.PostHogMock.registerCalls).toContainEqual(
    expect.objectContaining({ environment: 'staging', platform: 'ios' }),
  );
});

it('is inert without a project key, and stays inert across calls', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', '');

  const { getAnalyticsClient } = await importClient();

  expect(getAnalyticsClient()).toBeNull();
  expect(getAnalyticsClient()).toBeNull();
  expect(posthog.PostHogMock.calls).toHaveLength(0);
});

it('constructs one client no matter how many call sites ask for it', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');

  const { getAnalyticsClient, resetAnalyticsClient } = await importClient();
  const first = getAnalyticsClient();
  const second = getAnalyticsClient();

  expect(first).toBe(second);
  expect(posthog.PostHogMock.calls).toHaveLength(1);

  // The test seam resets the singleton so another case can assert fresh config.
  resetAnalyticsClient();
  expect(getAnalyticsClient()).not.toBe(first);
  expect(posthog.PostHogMock.calls).toHaveLength(2);
});

it('exposes the identity the handoff needs', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');

  const { getAnalyticsClient } = await importClient();
  const client = getAnalyticsClient();

  // The two ids are the only state carried into the shelter site, so the
  // adapter must pass both through rather than only the event path.
  expect(client?.getDistinctId()).toBe('distinct-1');
  expect(client?.getSessionId()).toBe('018f4c0e-0000-7000-8000-000000000000');
});

it('caches a failed init so a broken config costs one error, not one per event', async () => {
  vi.stubEnv('EXPO_PUBLIC_POSTHOG_API_KEY', 'phc_test');
  posthog.state.throwOnConstruct = true;
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

  const { getAnalyticsClient } = await importClient();

  expect(getAnalyticsClient()).toBeNull();
  expect(getAnalyticsClient()).toBeNull();

  // The constructor was attempted once; the failure was cached as "no client".
  expect(posthog.PostHogMock.attempts).toBe(1);
  expect(spy).toHaveBeenCalledTimes(1);
  expect(spy).toHaveBeenCalledWith(
    '[analytics] client init failed',
    'Error: init failed',
  );

  spy.mockRestore();
});
