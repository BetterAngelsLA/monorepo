import { randomUUID } from 'expo-crypto';

export { isFlowId } from './flowIdPattern';

/**
 * A UUID-shaped id for correlation only.
 *
 * Used when the native crypto module is unavailable. Predictability is fine
 * here: the id links events, it does not protect anything. It still matches the
 * route-param guard so completion is not silently dropped.
 */
function fallbackFlowId(): string {
  const bytes = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 256),
  );

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/**
 * The correlation id for one creation journey.
 *
 * Narrower than PostHog's `$session_id`: a session can contain many journeys,
 * and this is what pairs a start with the completion that may happen a screen
 * later. Random and client-data-free, so it is safe to carry in a route param.
 *
 * Never throws: generating the id must not abort the navigation that starts the
 * journey.
 */
export function createFlowId(): string {
  try {
    return randomUUID();
  } catch {
    return fallbackFlowId();
  }
}
