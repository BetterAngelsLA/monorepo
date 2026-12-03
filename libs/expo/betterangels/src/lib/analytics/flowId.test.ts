import { createFlowId, isFlowId } from './flowId';

const mocks = vi.hoisted(() => ({ randomUUID: vi.fn() }));

vi.mock('expo-crypto', () => ({ randomUUID: mocks.randomUUID }));

beforeEach(() => {
  mocks.randomUUID.mockReset();
});

it('uses the crypto UUID when it is available', () => {
  mocks.randomUUID.mockReturnValue('018f4c0e-0000-7000-8000-000000000001');

  expect(createFlowId()).toBe('018f4c0e-0000-7000-8000-000000000001');
});

it('falls back to a UUID-shaped id when crypto throws', () => {
  mocks.randomUUID.mockImplementation(() => {
    throw new Error('crypto unavailable');
  });

  // The id must still pass the route guard, or completion would be dropped
  // silently; it must not throw, or navigation would be aborted.
  expect(isFlowId(createFlowId())).toBe(true);
});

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
