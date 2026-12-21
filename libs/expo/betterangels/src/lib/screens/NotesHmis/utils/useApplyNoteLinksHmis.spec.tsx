import { act, renderHook } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';
import { ServiceRequestTypeEnum } from '../../../apollo';
import { useApplyNoteLinksHmis } from './useApplyNoteLinksHmis';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [mocks.mutate],
}));

vi.mock('./useApplyTasks', () => ({
  useApplyTasks: () => ({ applyTasks: vi.fn() }),
}));

describe('useApplyNoteLinksHmis service removal', () => {
  it('sends the client id for standard and other removals', async () => {
    mocks.mutate.mockResolvedValue({
      data: { removeHmisNoteServiceRequest: { id: 'removed' } },
    });

    const { result } = await renderHook(() =>
      useApplyNoteLinksHmis('client-1'),
    );

    await act(async () => {
      await result.current.applyServices(
        'note-1',
        ServiceRequestTypeEnum.Provided,
        {
          serviceRequests: [
            { id: '123', markedForDeletion: true, service: { id: 's1' } },
            {
              id: '456',
              markedForDeletion: true,
              serviceOther: 'Water bottles',
            },
          ],
        } as never,
      );
    });

    expect(mocks.mutate).toHaveBeenCalledTimes(2);

    const reasons = mocks.mutate.mock.calls.map(
      ([call]) => call.variables.data.clientHmisId,
    );
    expect(reasons).toEqual(['client-1', 'client-1']);

    const removed = mocks.mutate.mock.calls.map(
      ([call]) => call.variables.data.serviceRequestId,
    );
    expect(removed).toEqual(['123', '456']);
  });
});
