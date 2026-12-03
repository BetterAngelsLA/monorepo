import { usePathname, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AnalyticsEvent } from './events';
import { captureAnalytics } from './track';

/** The sheet route; sheets are identified by their opener's event. */
const MODAL_PATTERN = 'modal-screen';

/**
 * The route as a screen pattern: no groups, no `index`, no ids.
 *
 * `useSegments` returns the matched route names, so a dynamic segment stays
 * `[id]` — the pattern is safe to send where a pathname is not.
 */
export function screenPattern(segments: string[]): string {
  const pattern = segments
    .filter((segment) => !segment.startsWith('(') && segment !== 'index')
    .join('/');

  return pattern || 'index';
}

/**
 * Records one `screen_viewed` per route visit.
 *
 * Mounted once at the root: a screen added later is measured without anyone
 * instrumenting it, which is the one thing the action events cannot cover.
 * The change key is the pathname — `/client/1` to `/client/2` is a visit —
 * while the event carries the pattern, so no id reaches the analytics.
 *
 * The sheet route is skipped: one route renders every sheet, so it would be a
 * single opaque bucket. A sheet is identified by the event its opener emits.
 *
 * Returning from a sheet is not a new visit. That holds because the sheet
 * branch returns before `lastCountedPath` is written: the path the sheet was
 * drawn over is still the last counted one, so the return compares equal and
 * is skipped. Anything that writes the ref on the sheet route would recount
 * the screen underneath.
 */
export function AnalyticsScreenViews() {
  const pathname = usePathname();
  const segments = useSegments();
  const pattern = screenPattern(segments);
  /** The last pathname that was counted; a sheet never updates it. */
  const lastCountedPath = useRef<string | null>(null);

  useEffect(() => {
    if (pattern === MODAL_PATTERN) {
      return;
    }

    if (pathname === lastCountedPath.current) {
      return;
    }

    lastCountedPath.current = pathname;

    captureAnalytics(AnalyticsEvent.ScreenViewed, {
      to: pattern,
      $screen_name: pattern,
    });
  }, [pathname, pattern]);

  return null;
}
