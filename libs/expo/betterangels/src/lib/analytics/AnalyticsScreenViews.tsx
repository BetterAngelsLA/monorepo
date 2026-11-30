import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AnalyticsEvent, ScreenName } from './events';
import { screenForSegments } from './screenNames';
import { captureAnalytics } from './track';

/**
 * Records one `screen_viewed` per route visit.
 *
 * Mounted once at the root rather than in every screen: a screen added later
 * is then measured without anyone remembering to instrument it, and a route
 * that only re-renders cannot double count because the effect keys on the
 * resolved path, not on the component.
 *
 * `usePathname` resolves dynamic segments, so navigating from `/client/1` to
 * `/client/2` counts as a new visit. The path itself is used only as a change
 * key; the event carries the mapped, id-free screen name.
 *
 * A modal (`/modal`, `/modal-screen`) is a route of its own, so opening one is a
 * visit and is recorded as the `modal` screen. Closing it is not: the sheet was
 * drawn over a screen that has already been counted, and the pop back to that
 * path would otherwise count it again. Only the return to the exact path the
 * sheet was opened over is suppressed — a modal that leads on to a different
 * screen (`ClientSummary` replacing itself with the client profile, say) is a
 * real visit.
 */
export function AnalyticsScreenViews() {
  const pathname = usePathname();
  /** The path the open modal was drawn over, or null when none is open. */
  const pathnameUnderModal = useRef<string | null>(null);
  const previousPathname = useRef<string | null>(null);

  useEffect(() => {
    const previous = previousPathname.current;

    previousPathname.current = pathname;

    const screen = screenForSegments(pathname.split('/').filter(Boolean));

    if (screen === ScreenName.Modal) {
      // A modal is a visit of its own. Remember what it covers so its close can
      // be told apart from a navigation to a different screen.
      pathnameUnderModal.current = previous;
    } else if (pathname === pathnameUnderModal.current) {
      // Popped back to the screen the sheet was drawn over: already counted.
      pathnameUnderModal.current = null;

      return;
    } else {
      pathnameUnderModal.current = null;
    }

    captureAnalytics(AnalyticsEvent.ScreenViewed, {
      // Keep our own property for dashboards, and set PostHog's reserved one so
      // the event table's URL / SCREEN column is populated on native.
      screen,
      $screen_name: screen,
    });
  }, [pathname]);

  return null;
}
