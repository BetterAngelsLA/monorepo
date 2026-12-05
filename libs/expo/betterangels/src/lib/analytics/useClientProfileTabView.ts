import { useEffect, useRef } from 'react';
import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import {
  AnalyticsEvent,
  ClientProfileTabValue,
  toAnalyticsValue,
} from './events';
import { captureAnalytics } from './track';

/**
 * Records a client-profile tab, including the tab the screen lands on.
 *
 * There is no `screen_viewed`, so this is what says a worker was on a profile
 * and which part of it they opened. The landing tab is resolved before the
 * first render, so a deep link normally reports the tab it asked for rather
 * than the default followed by a change.
 *
 * The exception is a tab whose feature flag or permission has not resolved
 * yet: the first render clamps to the default, so a cold-start link to a
 * gated tab reports the default and then the gated tab. Nothing in the app
 * produces such a link today (`newTab` is only ever Tasks, Docs or Profile),
 * so this is accepted rather than gated on provider readiness.
 *
 * The key includes the client, so moving to another profile counts as a new
 * visit; re-rendering the same profile does not.
 */
export function useClientProfileTabView(
  tab: ClientViewTabEnum | string,
  clientProfileId: string,
): void {
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    const key = `${clientProfileId}:${tab}`;

    if (lastKey.current === key) {
      return;
    }

    lastKey.current = key;

    captureAnalytics(AnalyticsEvent.ClientProfileTabViewed, {
      // The hook is called with the Clarity screen's tabs too; both sets lower
      // to a `ClientProfileTabValue`.
      tab: toAnalyticsValue(tab) as ClientProfileTabValue,
      $screen_name: `client_profile/${toAnalyticsValue(tab)}`,
    });
  }, [clientProfileId, tab]);
}
