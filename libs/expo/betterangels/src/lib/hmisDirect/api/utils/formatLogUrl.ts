/**
 * The path of a request, decoded, with the query string dropped.
 *
 * Query parameters carry client ids and, on the search endpoints, the searched
 * name — logging them would put PHI in the dev console. What a log line needs
 * is the endpoint, and that is the path.
 */
export const formatLogUrl = (url: string): string => {
  const path = url.split('?')[0];

  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};
