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
