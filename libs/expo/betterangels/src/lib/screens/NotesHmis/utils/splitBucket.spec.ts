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
});
