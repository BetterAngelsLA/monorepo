import type { ViewportSize } from '@playwright/test';

/**
 * Viewport per device class. The app is mobile-first, so specs that care about
 * layout pin a band instead of relying on Playwright's 1280x720 default.
 */
export const VIEWPORTS = {
  DESKTOP: { width: 1280, height: 720 },
  TABLET: { width: 768, height: 1024 },
  MOBILE: { width: 375, height: 812 },
} satisfies Record<string, ViewportSize>;
