import { render } from '@testing-library/react-native';
import { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import { AnalyticsEvent } from './events';
import { useClientProfileTabView } from './useClientProfileTabView';

const captureAnalytics = vi.hoisted(() => vi.fn());

vi.mock('./track', () => ({ captureAnalytics }));

function Probe({ tab }: { tab: ClientViewTabEnum }) {
  useClientProfileTabView(tab);

  return null;
}

beforeEach(() => {
  captureAnalytics.mockReset();
});

it('does not record the initial landing as a tab view', async () => {
  await render(<Probe tab={ClientViewTabEnum.Profile} />);

  expect(captureAnalytics).not.toHaveBeenCalled();
});

it('records a tab the worker moves to', async () => {
  const view = await render(<Probe tab={ClientViewTabEnum.Profile} />);

  await view.rerender(<Probe tab={ClientViewTabEnum.Interactions} />);

  expect(captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ClientProfileTabViewed,
    {
      // The domain enum is lowered, so `tab` and `$screen_name` agree.
      tab: 'interactions',
      $screen_name: 'client_profile/interactions',
    },
  );
});

it('records only the resolved tab of a deep link', async () => {
  // The first render is the landing state; the effect then resolves the
  // requested tab. Only the requested tab is a tab view.
  const view = await render(<Probe tab={ClientViewTabEnum.Profile} />);

  await view.rerender(<Probe tab={ClientViewTabEnum.Docs} />);

  expect(captureAnalytics).toHaveBeenCalledTimes(1);
  expect(captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ClientProfileTabViewed,
    {
      tab: 'docs',
      $screen_name: 'client_profile/docs',
    },
  );
});

it('does not record again when the tab does not change', async () => {
  const view = await render(<Probe tab={ClientViewTabEnum.Profile} />);

  await view.rerender(<Probe tab={ClientViewTabEnum.Profile} />);

  expect(captureAnalytics).not.toHaveBeenCalled();
});
