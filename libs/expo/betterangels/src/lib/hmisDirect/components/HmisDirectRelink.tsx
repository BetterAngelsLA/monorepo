import { useApiConfig } from '@monorepo/ba-platform';
import { useEffect } from 'react';
import useAppState from '../../hooks/appState/useAppState';
import { useUser } from '../../providers/user/UserProvider';
import { resolveHmisDirectBaseUrl } from '../api/resolveHmisDirectBaseUrl';
import { useHmisDirectRelink } from '../hooks/useHmisDirectRelink';

/**
 * Renders nothing; silently restores an HMIS-capable Django session from the
 * Clarity session on the device whenever the app becomes active.
 *
 * Mounted once at the app root rather than under the HMIS screens: the case it
 * covers is precisely the one where `isHmisUser` is already false, so anything
 * gated on that flag would never run.
 */
export function HmisDirectRelink(): null {
  const { user } = useUser();
  const { apiUrl } = useApiConfig();
  const { appBecameActive } = useAppState();
  const relink = useHmisDirectRelink(resolveHmisDirectBaseUrl(apiUrl));

  useEffect(() => {
    // Already HMIS-authenticated — nothing to restore.
    if (user?.isHmisUser) return;

    void relink();
  }, [appBecameActive, user?.isHmisUser, relink]);

  return null;
}
