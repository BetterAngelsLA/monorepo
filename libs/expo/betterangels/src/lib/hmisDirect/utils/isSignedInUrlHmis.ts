/**
 * Whether a navigation landed on the signed-in Clarity app.
 *
 * Clarity serves the authenticated app under `/horizon`; before that every page
 * stays on `/login`. The match is on the path, not the whole URL, so a link like
 * `/login?next=/horizon` cannot be mistaken for a session.
 */
export const isSignedInUrlHmis = (url: string): boolean => {
  try {
    const { pathname } = new URL(url);

    return pathname === '/horizon' || pathname.startsWith('/horizon/');
  } catch {
    return false;
  }
};
