/**
 * The root screen tracker.
 *
 * The mapping is covered by `screenNames.test.ts`; this proves the wiring: one
 * event on mount, one per resolved path, no event on an unrelated re-render and
 * no second event for the screen a modal was drawn over once that modal closes.
 */
import { render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsScreenViews } from './AnalyticsScreenViews';
import { AnalyticsEvent, ScreenName } from './events';

const state = vi.hoisted(() => ({
  pathname: '/',
}));

const captureAnalytics = vi.hoisted(() => vi.fn());

vi.mock('expo-router', () => ({
  usePathname: () => state.pathname,
}));

vi.mock('./track', () => ({ captureAnalytics }));

beforeEach(() => {
  captureAnalytics.mockReset();
  state.pathname = '/';
});

describe('AnalyticsScreenViews', () => {
  it('records the screen on mount', async () => {
    state.pathname = '/interactions';

    await render(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenCalledWith(AnalyticsEvent.ScreenViewed, {
      screen: ScreenName.Interactions,
      $screen_name: ScreenName.Interactions,
    });
  });

  it('records a new visit when the route changes', async () => {
    state.pathname = '/';
    const view = await render(<AnalyticsScreenViews />);

    state.pathname = '/tasks';
    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.ScreenViewed,
      { screen: ScreenName.Clients, $screen_name: ScreenName.Clients },
    );
    expect(captureAnalytics).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ScreenViewed,
      { screen: ScreenName.Tasks, $screen_name: ScreenName.Tasks },
    );
  });

  it('records a new visit when only the route parameter changes', async () => {
    state.pathname = '/client/client-1';
    const view = await render(<AnalyticsScreenViews />);

    state.pathname = '/client/client-2';
    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenCalledTimes(2);
    expect(captureAnalytics).toHaveBeenNthCalledWith(
      1,
      AnalyticsEvent.ScreenViewed,
      {
        screen: ScreenName.ClientProfile,
        $screen_name: ScreenName.ClientProfile,
      },
    );
    expect(captureAnalytics).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ScreenViewed,
      {
        screen: ScreenName.ClientProfile,
        $screen_name: ScreenName.ClientProfile,
      },
    );
  });

  it('does not record again when the route is unchanged', async () => {
    state.pathname = '/client/client-1';
    const view = await render(<AnalyticsScreenViews />);

    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenCalledTimes(1);
  });

  it('records the modal a sheet opens', async () => {
    state.pathname = '/client/client-1';
    const view = await render(<AnalyticsScreenViews />);

    state.pathname = '/modal-screen';
    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ScreenViewed,
      { screen: ScreenName.Modal, $screen_name: ScreenName.Modal },
    );
  });

  it('does not count the screen a modal closes back to', async () => {
    state.pathname = '/client/client-1';
    const view = await render(<AnalyticsScreenViews />);

    state.pathname = '/modal-screen';
    await view.rerender(<AnalyticsScreenViews />);

    // The profile visit was counted on mount; the sheet was only drawn over it,
    // so dismissing it is not a second visit.
    state.pathname = '/client/client-1';
    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenCalledTimes(2);
    expect(captureAnalytics).toHaveBeenNthCalledWith(
      2,
      AnalyticsEvent.ScreenViewed,
      { screen: ScreenName.Modal, $screen_name: ScreenName.Modal },
    );
  });

  it('counts a different screen reached from a modal', async () => {
    state.pathname = '/';
    const view = await render(<AnalyticsScreenViews />);

    state.pathname = '/modal-screen';
    await view.rerender(<AnalyticsScreenViews />);

    // A modal that hands over to the client profile, rather than popping back
    // to the list it was drawn over, is a real visit.
    state.pathname = '/client/client-1';
    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenCalledTimes(3);
    expect(captureAnalytics).toHaveBeenNthCalledWith(
      3,
      AnalyticsEvent.ScreenViewed,
      {
        screen: ScreenName.ClientProfile,
        $screen_name: ScreenName.ClientProfile,
      },
    );
  });

  it('counts a later visit to a screen a modal was closed back to', async () => {
    state.pathname = '/client/client-1';
    const view = await render(<AnalyticsScreenViews />);

    state.pathname = '/modal-screen';
    await view.rerender(<AnalyticsScreenViews />);

    state.pathname = '/client/client-1';
    await view.rerender(<AnalyticsScreenViews />); // suppressed

    state.pathname = '/tasks';
    await view.rerender(<AnalyticsScreenViews />);

    // The suppression must not outlive the modal: leaving and coming back is a
    // new visit.
    state.pathname = '/client/client-1';
    await view.rerender(<AnalyticsScreenViews />);

    expect(captureAnalytics).toHaveBeenCalledTimes(4);
    expect(captureAnalytics).toHaveBeenNthCalledWith(
      4,
      AnalyticsEvent.ScreenViewed,
      {
        screen: ScreenName.ClientProfile,
        $screen_name: ScreenName.ClientProfile,
      },
    );
  });
});
