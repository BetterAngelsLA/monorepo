import { createFlowId } from './flowId';
import { isFlowId } from './flowIdPattern';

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
