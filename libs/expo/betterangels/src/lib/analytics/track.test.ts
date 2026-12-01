import { getAnalyticsClient } from './client';
import { AnalyticsEvent, ScreenName } from './events';
import { captureAnalytics } from './track';

vi.mock('./client', () => ({ getAnalyticsClient: vi.fn() }));

const mockedGetClient = vi.mocked(getAnalyticsClient);

beforeEach(() => {
  mockedGetClient.mockReset();
});

it('does nothing, and throws nothing, when analytics is not configured', () => {
  mockedGetClient.mockReturnValue(null);

  // A build with no key, a Node render and a device before init all land here;
  // the screen that called this must still render.
  expect(() =>
    captureAnalytics(AnalyticsEvent.ScreenViewed, {
      screen: ScreenName.Clients,
      $screen_name: ScreenName.Clients,
    }),
  ).not.toThrow();
});

it('forwards the event name and properties to the client', () => {
  const capture = vi.fn();
  mockedGetClient.mockReturnValue({ capture } as never);

  captureAnalytics(AnalyticsEvent.ScreenViewed, {
    screen: ScreenName.Interactions,
    $screen_name: ScreenName.Interactions,
  });

  expect(capture).toHaveBeenCalledWith(AnalyticsEvent.ScreenViewed, {
    screen: ScreenName.Interactions,
    $screen_name: ScreenName.Interactions,
  });
});

// Call sites capture from inside the handler that navigates or saves, so a
// throw here would abort the action the measurement is about.
it('swallows a failing client so the action still completes', () => {
  const capture = vi.fn(() => {
    throw new Error('queue full');
  });
  mockedGetClient.mockReturnValue({ capture } as never);

  expect(() =>
    captureAnalytics(AnalyticsEvent.ScreenViewed, {
      screen: ScreenName.Tasks,
      $screen_name: ScreenName.Tasks,
    }),
  ).not.toThrow();
});

it('swallows a client that cannot even be constructed', () => {
  // A bad key or a missing native module surfaces here, before there is a
  // client to call `capture` on.
  mockedGetClient.mockImplementation(() => {
    throw new Error('init failed');
  });

  expect(() =>
    captureAnalytics(AnalyticsEvent.ScreenViewed, {
      screen: ScreenName.Tasks,
      $screen_name: ScreenName.Tasks,
    }),
  ).not.toThrow();
});

it('logs the event and a reason, never the thrown payload', () => {
  const leaked = Object.assign(new Error('queue full'), {
    payload: { screen: ScreenName.Clients },
  });
  mockedGetClient.mockReturnValue({
    capture: () => {
      throw leaked;
    },
  } as never);
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

  captureAnalytics(AnalyticsEvent.ScreenViewed, {
    screen: ScreenName.Clients,
    $screen_name: ScreenName.Clients,
  });

  // An SDK error can carry the request it failed on, and the request is the
  // payload — device logs and crash reports are a wider surface than the client.
  expect(spy).toHaveBeenCalledWith(
    '[analytics] capture failed',
    AnalyticsEvent.ScreenViewed,
    'Error: queue full',
  );
  expect(spy.mock.calls[0]).not.toContain(leaked);

  spy.mockRestore();
});

it('logs a placeholder when what was thrown is not an Error', () => {
  mockedGetClient.mockReturnValue({
    capture: () => {
      // A non-Error thrown value is a real SDK failure mode: the catch must not
      // assume it has a message to print.
      // eslint-disable-next-line no-throw-literal
      throw 'refused';
    },
  } as never);
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

  captureAnalytics(AnalyticsEvent.ScreenViewed, {
    screen: ScreenName.Clients,
    $screen_name: ScreenName.Clients,
  });

  expect(spy).toHaveBeenCalledWith(
    '[analytics] capture failed',
    AnalyticsEvent.ScreenViewed,
    'non-error thrown',
  );

  spy.mockRestore();
});
