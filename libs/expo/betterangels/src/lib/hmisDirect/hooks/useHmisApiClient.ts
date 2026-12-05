import { useApiConfig } from '@monorepo/ba-platform';
import { useMemo } from 'react';
import { createApiClientHmis, resolveHmisBaseUrl } from '../api';

/**
 * The Clarity client for the HMIS host this build talks to.
 *
 * Every direct-HMIS caller needs the same two things: the host resolved from the
 * BA backend's `apiUrl`, and one client bound to that host. Building them per
 * call site copied the same three lines into nine places; a site that resolved
 * the host differently would talk to the wrong environment with a valid
 * session.
 *
 * `baseUrl` is returned alongside the client because the query-key factories
 * include it, so a host change invalidates the cache.
 */
export function useHmisApiClient() {
  const { apiUrl } = useApiConfig();
  const baseUrl = resolveHmisBaseUrl(apiUrl);

  const apiClient = useMemo(() => createApiClientHmis(baseUrl), [baseUrl]);

  return { apiClient, baseUrl };
}
