/**
 * HMIS prod — experimental feature namespace.
 *
 * Feature-private by design: only public entry points are exported here.
 * Internal screens/components/api/hooks added under this folder should stay
 * unexported unless deliberately made public.
 */
export { HmisClient } from './HmisClient';
export { ClientsScreenHmis } from './ClientsScreenHmis';
export { resolveHomeScreenHmis } from './resolveHomeScreenHmis';
export { HmisRelink } from './components/HmisRelink';
export { HmisWebViewLogin } from './components/HmisWebViewLogin';
export { useLinkHmisSession } from './hooks/useLinkHmisSession';
