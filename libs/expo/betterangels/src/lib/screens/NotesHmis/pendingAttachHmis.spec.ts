import { ServiceRequestTypeEnum } from '../../apollo';
import {
  buildPendingStepsHmis,
  retryPendingAttachStepsHmis,
  type TPendingAttach,
} from './pendingAttachHmis';

const location = {
  latitude: 34.05,
  longitude: -118.24,
  formattedAddress: '1 Main St',
};

describe('buildPendingStepsHmis', () => {
  it('keeps only the steps the submit state did not mark applied', () => {
    const { steps, droppedLocation } = buildPendingStepsHmis({
      location,
      services: {
        [ServiceRequestTypeEnum.Provided]: {
          serviceRequests: [
            { id: 'req-1', service: { id: 'svc-1', label: 'Food' } },
          ],
        },
      },
      tasks: [
        {
          summary: 'Call back',
          teamId: null,
          assigneeId: null,
          description: null,
          status: null,
        },
      ],
      applied: { location: true },
    });

    expect(steps.map((s) => s.key)).toEqual([
      'tasks',
      `services-${ServiceRequestTypeEnum.Provided}`,
    ]);
    expect(droppedLocation).toBe(false);
  });

  it('is empty when everything applied', () => {
    const { steps, droppedLocation } = buildPendingStepsHmis({
      location,
      services: {},
      tasks: [],
      applied: { location: true, tasks: true },
    });

    expect(steps).toEqual([]);
    expect(droppedLocation).toBe(false);
  });

  it('reports a location that has no point instead of silently dropping it', () => {
    const { steps, droppedLocation } = buildPendingStepsHmis({
      location: { formattedAddress: '1 Main St' },
      services: {},
      tasks: [],
      applied: {},
    });

    expect(steps).toEqual([]);
    expect(droppedLocation).toBe(true);
  });
});

describe('retryPendingAttachStepsHmis', () => {
  it('replays each stored step against the existing note id', async () => {
    const pending: TPendingAttach = {
      clientHmisId: 'client-1',
      hmisBaseUrl: 'https://clarity.test',
      noteHmisId: 'note-1',
      createdAt: Date.now(),
      steps: [
        { key: 'location', location },
        {
          key: `services-${ServiceRequestTypeEnum.Provided}`,
          type: ServiceRequestTypeEnum.Provided,
          bucket: { serviceRequests: [] },
        },
        { key: 'tasks', tasks: [] },
      ],
    };
    const actions = {
      applyLocation: vi.fn().mockResolvedValue(undefined),
      applyServices: vi.fn().mockResolvedValue(undefined),
      applyTasks: vi.fn().mockResolvedValue(undefined),
    };
    const onProgress = vi.fn();

    await retryPendingAttachStepsHmis(pending, actions, onProgress);

    expect(actions.applyLocation).toHaveBeenCalledWith('note-1', location);
    expect(actions.applyServices).toHaveBeenCalledWith(
      'note-1',
      ServiceRequestTypeEnum.Provided,
      { serviceRequests: [] },
    );
    expect(actions.applyTasks).toHaveBeenCalledWith([], 'note-1', 'client-1');
    expect(onProgress).toHaveBeenCalledTimes(3);
    expect(onProgress.mock.calls[2][0].steps).toEqual([]);
  });
});
