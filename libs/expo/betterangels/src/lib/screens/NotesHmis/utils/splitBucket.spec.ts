import splitBucket from './splitBucket';

describe('splitBucket', () => {
  it('does not send a client-side temporary id as a delete', () => {
    const groups = splitBucket({
      serviceRequests: [
        {
          id: 'tmp-other-0',
          markedForDeletion: true,
          serviceOther: 'Bus pass',
        },
      ],
    });

    expect(groups.toDeleteOther).toEqual([]);
    expect(groups.toDeleteStandard).toEqual([]);
  });

  it('sends a persisted id marked for deletion as a delete', () => {
    const groups = splitBucket({
      serviceRequests: [
        {
          id: 'persisted-other-0',
          markedForDeletion: true,
          serviceOther: 'Bus pass',
        },
        {
          id: 'persisted-standard-0',
          markedForDeletion: true,
          service: { id: 'svc-1', label: 'Food' },
        },
      ],
    });

    expect(groups.toDeleteOther).toEqual([
      { serviceRequestId: 'persisted-other-0' },
    ]);
    expect(groups.toDeleteStandard).toEqual([
      { serviceRequestId: 'persisted-standard-0' },
    ]);
  });
});
