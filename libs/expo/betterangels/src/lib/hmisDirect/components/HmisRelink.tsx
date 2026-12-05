import { useApiConfig } from '@monorepo/ba-platform';
import { useEffect, useRef } from 'react';
import useAppState from '../../hooks/appState/useAppState';
import { useUser } from '../../providers/user/UserProvider';
import { resolveHmisBaseUrl } from '../api/resolveHmisBaseUrl';
import { useHmisRelink } from '../hooks/useHmisRelink';

/**
 * Restores an HMIS-capable Django session from the device's Clarity session
 * whenever the app becomes active. Mounted at the app root: the case it covers
 * is the one where `isHmisUser` is already false.
 */
export function HmisRelink(): null {
  const { user } = useUser();
  const { apiUrl } = useApiConfig();
  const { appBecameActive } = useAppState();
  const relink = useHmisRelink(resolveHmisBaseUrl(apiUrl));
  const inFlight = useRef(false);

  useEffect(() => {
    // A signed-out session must never run this: `/auth` clears the cookie jar,
    // and racing that wipe would destroy the very session we want to reuse.
    // `user` also has to be loaded, so the initial undefined render is skipped.
    if (!user || user.isHmisUser || inFlight.current) return;

    inFlight.current = true;
    void relink().finally(() => {
      inFlight.current = false;
    });
  }, [appBecameActive, user, relink]);

  return null;
}
