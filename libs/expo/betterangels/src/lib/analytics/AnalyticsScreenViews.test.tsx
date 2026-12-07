import { render } from '@testing-library/react-native';
import { AnalyticsScreenViews } from './AnalyticsScreenViews';
import { AnalyticsEvent } from './events';

const mocks = vi.hoisted(() => ({
  captureAnalytics: vi.fn(),
  state: { pathname: '/', segments: ['(tabs)'] as string[] },
}));

vi.mock('expo-router', () => ({
  usePathname: () => mocks.state.pathname,
  useSegments: () => mocks.state.segments,
}));

vi.mock('./track', () => ({ captureAnalytics: mocks.captureAnalytics }));

function navigate(pathname: string, segments: string[]) {
  mocks.state.pathname = pathname;
  mocks.state.segments = segments;
}

async function viewAt(pathname: string, segments: string[]) {
  navigate(pathname, segments);

  return render(<AnalyticsScreenViews />);
}

beforeEach(() => {
  mocks.captureAnalytics.mockReset();
  navigate('/', ['(tabs)']);
});

it('records the landing screen without its route group', async () => {
  await viewAt('/', ['(tabs)', 'index']);

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ScreenViewed,
    { to: 'index', $screen_name: 'index' },
  );
});

it('records a screen once, as a pattern with no ids', async () => {
  const view = await viewAt('/client/1', [
    '(private-screens)',
    'client',
    '[id]',
  ]);

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(1);
  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ScreenViewed,
    { to: 'client/[id]', $screen_name: 'client/[id]' },
  );

  await view.rerender(<AnalyticsScreenViews />);

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(1);
});

it('counts moving between two records of the same kind', async () => {
  const view = await viewAt('/client/1', ['client', '[id]']);

  navigate('/client/2', ['client', '[id]']);
  await view.rerender(<AnalyticsScreenViews />);

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(2);
  expect(mocks.captureAnalytics).toHaveBeenLastCalledWith(
    AnalyticsEvent.ScreenViewed,
    { to: 'client/[id]', $screen_name: 'client/[id]' },
  );
});

it('does not count the sheet route or the return from it', async () => {
  const view = await viewAt('/client/1', ['client', '[id]']);

  navigate('/modal-screen', ['modal-screen']);
  await view.rerender(<AnalyticsScreenViews />);

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(1);

  navigate('/client/1', ['client', '[id]']);
  await view.rerender(<AnalyticsScreenViews />);

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(1);
});

it('counts a different screen reached from a sheet', async () => {
  const view = await viewAt('/', ['(tabs)']);

  navigate('/modal-screen', ['modal-screen']);
  await view.rerender(<AnalyticsScreenViews />);

  navigate('/client/1', ['client', '[id]']);
  await view.rerender(<AnalyticsScreenViews />);

  expect(mocks.captureAnalytics).toHaveBeenCalledTimes(2);
  expect(mocks.captureAnalytics).toHaveBeenLastCalledWith(
    AnalyticsEvent.ScreenViewed,
    { to: 'client/[id]', $screen_name: 'client/[id]' },
  );
});

it('names an unmatched route rather than dropping it', async () => {
  await viewAt('/nope/1', ['+not-found']);

  expect(mocks.captureAnalytics).toHaveBeenCalledWith(
    AnalyticsEvent.ScreenViewed,
    { to: '+not-found', $screen_name: '+not-found' },
  );
});
