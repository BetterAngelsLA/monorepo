import { useApiConfig } from '@monorepo/ba-platform';
import { useFeatureFlagActive } from '@monorepo/react/shared';
import { useEffect, useRef } from 'react';
import useAppState from '../../hooks/appState/useAppState';
import { useUser } from '../../providers/user/UserProvider';
import { FeatureFlags } from '../../static';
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
  const enabled = useFeatureFlagActive(FeatureFlags.HMIS_DIRECT_DEMO);
  const relink = useHmisDirectRelink(resolveHmisDirectBaseUrl(apiUrl));
  const inFlight = useRef(false);

  useEffect(() => {
    // A signed-out session must never run this: `/auth` clears the cookie jar,
    // and racing that wipe would destroy the very session we want to reuse.
    // `user` also has to be loaded, so the initial undefined render is skipped.
    if (!enabled || !user || user.isHmisUser || inFlight.current) return;

    inFlight.current = true;
    void relink().finally(() => {
      inFlight.current = false;
    });
  }, [appBecameActive, enabled, user, relink]);

  return null;
}
