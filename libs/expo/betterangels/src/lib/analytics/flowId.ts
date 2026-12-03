import { randomUUID } from 'expo-crypto';

const FLOW_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether a route param carries an id this app generated.
 *
 * Route params are user-editable on web, so an arbitrary string must not reach
 * an event property just because it arrived in `interactionFlowId`.
 */
export function isFlowId(value: unknown): value is string {
  return typeof value === 'string' && FLOW_ID_PATTERN.test(value);
}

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
