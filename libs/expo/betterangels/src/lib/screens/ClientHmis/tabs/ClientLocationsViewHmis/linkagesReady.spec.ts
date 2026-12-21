import { areLinkagesReady } from './linkagesReady';

describe('areLinkagesReady', () => {
  it('waits for the first load', () => {
    expect(
      areLinkagesReady({ hasData: false, hasError: false, loading: true }),
    ).toBe(false);
  });

  it('stays ready during a background refetch once data exists', () => {
    expect(
      areLinkagesReady({ hasData: true, hasError: false, loading: true }),
    ).toBe(true);
  });

  it('is ready after a failure so the fallback can run', () => {
    expect(
      areLinkagesReady({ hasData: false, hasError: true, loading: false }),
    ).toBe(true);
  });
});
