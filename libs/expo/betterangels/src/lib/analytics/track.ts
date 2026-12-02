import { getAnalyticsClient } from './client';
import type { AnalyticsEventName, AnalyticsEventProperties } from './events';

export type Capture = <E extends AnalyticsEventName>(
  event: E,
  properties?: AnalyticsEventProperties[E],
) => void;

/**
 * Sends one event, or does nothing when analytics is not configured.
 *
 * The non-React counterpart of `useAnalytics`, for event handlers and helpers
 * that are not components (or that must keep a stable callback identity). Call
 * sites stay free of `client === null` branches: a build without a key, a
 * custom dev build and an offline device all fall through here without changing
 * what the screen does.
 */
export const captureAnalytics: Capture = (event, properties) => {
  try {
    getAnalyticsClient()?.capture(event, properties);
  } catch (err) {
    /**
     * Swallowed on purpose: instrumentation must never break the action it is
     * measuring. A bad key, a missing native module or a full queue is an
     * analytics problem, not a reason for a navigation or a save to fail.
     *
     * Only the event name and a reason are logged. An SDK error can carry the
     * request it failed on, and the request is the payload — device logs and
     * crash reports are a wider surface than the analytics client itself.
     */
    console.error(
      '[analytics] capture failed',
      event,
      err instanceof Error ? `${err.name}: ${err.message}` : 'non-error thrown',
    );
  }
};
