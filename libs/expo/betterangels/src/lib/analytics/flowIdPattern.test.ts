import { isFlowId } from './flowIdPattern';

it('accepts a generated UUID', () => {
  expect(isFlowId('018f4c0e-0000-7000-8000-000000000001')).toBe(true);
});

it('rejects a user-supplied route param', () => {
  // The query string is editable on web; only an id this app generated may
  // reach an event property.
  expect(isFlowId('some-client-name')).toBe(false);
  expect(isFlowId('')).toBe(false);
  expect(isFlowId(undefined)).toBe(false);
  expect(isFlowId(null)).toBe(false);
  expect(isFlowId(42)).toBe(false);
});
