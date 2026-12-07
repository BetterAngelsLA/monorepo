import { useEffect, useRef } from 'react';
import useAppState from '../../hooks/appState/useAppState';
import { useUser } from '../../providers/user/UserProvider';
import { hasHmisDeviceMarkerHmis } from '../api/hmisDeviceMarkerHmis';
import { useHmisApiClient } from '../hooks/useHmisApiClient';
import { useHmisRelink } from '../hooks/useHmisRelink';

/**
 * Restores an HMIS-capable Django session from the device's Clarity session
 * whenever the app becomes active. Mounted at the app root: the case it covers
 * is the one where `isHmisUser` is already false.
 */
export function HmisRelink(): null {
  const { user } = useUser();
  const { baseUrl } = useHmisApiClient();
  const { appBecameActive } = useAppState();
  const relink = useHmisRelink(baseUrl);
  const inFlight = useRef(false);

  useEffect(() => {
    // A signed-out session must never run this: `/auth` clears the cookie jar,
    // and racing that wipe would destroy the very session we want to reuse.
    // `user` also has to be loaded, so the initial undefined render is skipped.
    if (!user || user.isHmisUser || inFlight.current) return;

    inFlight.current = true;
    void (async () => {
      // Only a device that has used HMIS may relink: a leftover Clarity cookie
      // must not replace a credential session with the Clarity-linked account.
      if (await hasHmisDeviceMarkerHmis()) {
        await relink();
      }
    })().finally(() => {
      inFlight.current = false;
    });
  }, [appBecameActive, user, relink]);

  return null;
}
