import { render } from '@testing-library/react-native';
import { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import { AnalyticsEvent } from './events';
import { useClientProfileTabView } from './useClientProfileTabView';

const captureAnalytics = vi.hoisted(() => vi.fn());

vi.mock('./track', () => ({ captureAnalytics }));

function Probe({
  tab,
  clientProfileId = 'client-1',
}: {
  tab: ClientViewTabEnum;
  clientProfileId?: string;
}) {
  useClientProfileTabView(tab, clientProfileId);

  return null;
}

beforeEach(() => {
  captureAnalytics.mockReset();
});

it('records the tab the profile lands on', async () => {
  await render(<Probe tab={ClientViewTabEnum.Profile} />);

  expect(captureAnalytics).toHaveBeenCalledTimes(1);
  expect(captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ClientProfileTabViewed,
    {
      tab: 'profile',
      $screen_name: 'client_profile/profile',
    },
  );
});

it('records the tab a deep link resolved to, once', async () => {
  await render(<Probe tab={ClientViewTabEnum.Docs} />);

  expect(captureAnalytics).toHaveBeenCalledTimes(1);
  expect(captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ClientProfileTabViewed,
    {
      tab: 'docs',
      $screen_name: 'client_profile/docs',
    },
  );
});

it('records each tab the worker moves to', async () => {
  const view = await render(<Probe tab={ClientViewTabEnum.Profile} />);

  await view.rerender(<Probe tab={ClientViewTabEnum.Interactions} />);
  await view.rerender(<Probe tab={ClientViewTabEnum.Docs} />);

  expect(captureAnalytics).toHaveBeenCalledTimes(3);
  expect(captureAnalytics).toHaveBeenNthCalledWith(
    1,
    AnalyticsEvent.ClientProfileTabViewed,
    { tab: 'profile', $screen_name: 'client_profile/profile' },
  );
  expect(captureAnalytics).toHaveBeenNthCalledWith(
    2,
    AnalyticsEvent.ClientProfileTabViewed,
    { tab: 'interactions', $screen_name: 'client_profile/interactions' },
  );
  expect(captureAnalytics).toHaveBeenNthCalledWith(
    3,
    AnalyticsEvent.ClientProfileTabViewed,
    { tab: 'docs', $screen_name: 'client_profile/docs' },
  );
});

it('does not record again when the tab does not change', async () => {
  const view = await render(<Probe tab={ClientViewTabEnum.Profile} />);

  await view.rerender(<Probe tab={ClientViewTabEnum.Profile} />);

  expect(captureAnalytics).toHaveBeenCalledTimes(1);
});

it('counts a profile the worker moves to as a new view', async () => {
  const view = await render(<Probe tab={ClientViewTabEnum.Profile} />);

  await view.rerender(
    <Probe clientProfileId="client-2" tab={ClientViewTabEnum.Profile} />,
  );

  expect(captureAnalytics).toHaveBeenCalledTimes(2);
});
