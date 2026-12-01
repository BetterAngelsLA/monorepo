import { useEffect, useRef } from 'react';
import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import { AnalyticsEvent, toAnalyticsValue } from './events';
import { clientProfileTabScreenName } from './screenNames';
import { captureAnalytics } from './track';

/**
 * Records a client-profile tab only when the worker changes tabs.
 *
 * The initial landing is already a `screen_viewed`; emitting a tab event for
 * it would double count the screen and, on a deep link, report the default
 * Profile tab before the requested tab. The first render visits the tab the
 * screen chose for the worker, not a tab they picked.
 */
export function useClientProfileTabView(tab: ClientViewTabEnum): void {
  const skippedInitial = useRef(false);

  useEffect(() => {
    if (!skippedInitial.current) {
      skippedInitial.current = true;

      return;
    }

    captureAnalytics(AnalyticsEvent.ClientProfileTabViewed, {
      tab: toAnalyticsValue(tab),
      $screen_name: clientProfileTabScreenName(tab),
    });
  }, [tab]);
}
