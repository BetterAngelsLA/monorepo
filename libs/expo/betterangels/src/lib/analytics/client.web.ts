import {
  POSTHOG_PROXY_HOST,
  POSTHOG_UI_HOST,
  stripUrlProperties,
} from '@monorepo/shared/shelter-handoff';
import posthog, { type PostHogConfig } from 'posthog-js';
import type { AnalyticsClient } from './clientContract';
import { analyticsConfig } from './config';

/**
 * PostHog for the app's web build.
 *
 * A separate implementation from `client.ts`, not a config branch: the React
 * Native SDK records by capturing native views, depends only on
 * `@posthog/core` and ships no rrweb, so on web it delivered events and zero
 * snapshots without logging anything. `posthog-js` is the SDK that has a DOM
 * recorder — and it is also the one whose capture defaults have to be turned
 * off for a surface that renders client records.
 */
let client: AnalyticsClient | null | undefined;

/**
 * Options for `posthog-js`, factored out so the privacy decisions below can be
 * asserted in a test.
 */
export function webAnalyticsConfig(): Partial<PostHogConfig> {
  return {
    // Through the same first-party proxy as the shelter site, so a blocker that
    // matches PostHog's domains does not silently drop the app's events.
    api_host: POSTHOG_PROXY_HOST,
    ui_host: POSTHOG_UI_HOST,
    // Pin the config-era rather than inheriting whatever the SDK does by
    // default, so a dependency bump cannot change capture behaviour silently.
    defaults: '2026-08-30',
    /**
     * Replay stays off here even though this SDK can now do it.
     *
     * This build renders client names, notes, dates of birth and document
     * previews as DOM. `posthog-react-native` could not record any of it, so
     * turning recording on is a decision about masking every one of those
     * surfaces — not something a config change should make on its own. The
     * masks below are where a deliberate enablement would start, and they are
     * not sufficient yet: `ReplayMask` is a `View` with an accessibility label,
     * which rrweb cannot match, so images behind one need a DOM block class
     * before recording this surface is safe.
     */
    disable_session_recording: true,
    session_recording: {
      maskAllInputs: true,
      // `*` masks every text node, i.e. the client names and note bodies.
      maskTextSelector: '*',
      blockSelector: '.ph-no-capture',
    },
    /**
     * Both default on, and both ship the page URL: on a client profile that
     * carries the client id in the path, and on autocapture it also carries the
     * text of whatever was clicked.
     */
    capture_pageview: false,
    capture_pageleave: false,
    autocapture: false,
    /**
     * Those three flags stop the events the SDK sends on its own, not the URL it
     * attaches to every `capture()`. A client profile is `/client/<id>`, so the
     * URL properties come off here rather than relying on the flags.
     *
     * `before_send`, not `sanitize_properties`: the latter is deprecated in the
     * pinned SDK, and `before_send` runs once every property is computed.
     *
     * No route context is lost that this build needs: the funnel is two named
     * events, and anything that wants the surface can send it as its own
     * non-identifying property.
     */
    before_send: (event) => {
      // A throw here makes posthog-js drop the event silently, so an event
      // without properties is returned untouched rather than looked into.
      if (!event?.properties) {
        return event;
      }

      return { ...event, properties: stripUrlProperties(event.properties) };
    },
    // localStorage rather than the default cookie jar: nothing else on this
    // origin needs the id, and no cookie is set in a staff browser.
    persistence: 'localStorage',
  };
}

/** `posthog-js` names its accessors differently from the React Native SDK. */
function toAnalyticsClient(instance: typeof posthog): AnalyticsClient {
  return {
    capture: (event, properties) => instance.capture(event, properties),
    /**
     * Nothing to delegate to: a `posthog-js` instance has no `flush` at all
     * (checked on 1.447.9, own property and prototype chain), and `shutdown()`
     * — the only public one — tears the client down. The queue drains on its own
     * timer and on pagehide, so this is a deliberate no-op.
     *
     * Nothing on web calls it either: `shouldFlushBeforeOpen('web')` is false,
     * because awaiting here would spend the user activation `window.open` needs.
     * If posthog-js ever grows a queue flush, delegate to it here.
     */
    flush: async () => undefined,
    identify: (distinctId) => instance.identify(distinctId),
    /** Same reason as the native client: `reset()` drops registered props. */
    reset: () => {
      instance.reset();
      instance.register(analyticsConfig.commonProperties);
    },
    getDistinctId: () => instance.get_distinct_id(),
    getSessionId: () => instance.get_session_id(),
  };
}

export function getAnalyticsClient(): AnalyticsClient | null {
  if (client !== undefined) {
    return client;
  }

  // A static render has no browser to measure; answer with "nothing to send to"
  // rather than constructing a client against a missing `window`.
  if (!analyticsConfig.enabled || typeof window === 'undefined') {
    client = null;

    return client;
  }

  try {
    posthog.init(analyticsConfig.apiKey, webAnalyticsConfig());
    posthog.register(analyticsConfig.commonProperties);

    client = toAnalyticsClient(posthog);
  } catch (error) {
    /**
     * The same cache as the native client: a broken key or a blocked bundle
     * should cost one error, not one per event.
     */
    console.error(
      '[analytics] client init failed',
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : 'non-error thrown',
    );

    client = null;
  }

  return client ?? null;
}

/**
 * Test seam: forget the singleton so a test can assert against a fresh config.
 */
export function resetAnalyticsClient(): void {
  client = undefined;
}
