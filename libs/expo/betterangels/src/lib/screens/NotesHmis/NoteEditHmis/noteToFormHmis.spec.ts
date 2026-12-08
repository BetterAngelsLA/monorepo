import { noteToFormHmis, sameLocationHmis } from './noteToFormHmis';

const note = {
  id: 'n1',
  title: 'Met Bobby',
  date: '2026-01-14',
  note: '<p>Hello <strong>there</strong></p>',
  ref_client_program: 12,
} as never;

const linkages = {
  location: {
    id: 'l1',
    point: [-118.24, 34.05],
    address: {
      street: '1 Main St',
      city: 'LA',
      state: 'CA',
      zipCode: '90012',
      formattedAddress: '1 Main St, LA, CA 90012',
    },
  },
  providedServices: [{ id: 's1', service: { id: 'svc1', label: 'Food' } }],
  requestedServices: [],
  tasks: [
    {
      id: 't1',
      summary: 'Call back',
      status: 'TO_DO',
      description: 'Ask about housing',
      team: { id: 'team1' },
      assignee: { id: 'user1' },
    },
  ],
} as never;

describe('noteToFormHmis', () => {
  it('maps the note, its date and its program', () => {
    const form = noteToFormHmis(note, linkages);

    expect(form.title).toBe('Met Bobby');
    expect(form.note).toBe('<p>Hello <strong>there</strong></p>');
    expect(form.refClientProgram).toBe('12');
    expect(form.date?.getFullYear()).toBe(2026);
    expect(form.date?.getMonth()).toBe(0);
    expect(form.date?.getDate()).toBe(14);
  });

  it('maps the location and the services we hold', () => {
    const form = noteToFormHmis(note, linkages);

    expect(form.location).toMatchObject({
      latitude: 34.05,
      longitude: -118.24,
      formattedAddress: '1 Main St, LA, CA 90012',
    });
    expect(form.services?.PROVIDED?.serviceRequests).toEqual([
      { id: 's1', service: { id: 'svc1', label: 'Food' } },
    ]);
  });

  it('maps a linked task with the columns an edit may change', () => {
    const form = noteToFormHmis(note, linkages);

    expect(form.tasks).toEqual([
      {
        id: 't1',
        summary: 'Call back',
        teamId: 'team1',
        assigneeId: 'user1',
        description: 'Ask about housing',
        status: 'TO_DO',
      },
    ]);
  });

  it('drops a location whose address is empty', () => {
    const form = noteToFormHmis(note, {
      ...(linkages as unknown as Record<string, unknown>),
      location: {
        id: 'l1',
        point: [-118.24, 34.05],
        address: { street: null, city: null, state: null, zipCode: null },
      },
    } as never);

    expect(form.location).toBeUndefined();
  });

  it('leaves links empty when none are held', () => {
    const form = noteToFormHmis(note, undefined);

    expect(form.location).toBeUndefined();
    expect(form.tasks).toEqual([]);
    expect(form.services?.PROVIDED?.serviceRequests).toEqual([]);
  });
});

describe('sameLocationHmis', () => {
  it('does not throw when a point-only draft has no address', () => {
    expect(
      sameLocationHmis(
        { latitude: 34, longitude: -118 } as never,
        { latitude: 34, longitude: -118, formattedAddress: '1 Main St' } as never,
      ),
    ).toBe(false);
  });

  it('treats case and surrounding whitespace as the same address', () => {
    expect(
      sameLocationHmis(
        { latitude: 34, longitude: -118, formattedAddress: ' 1 Main St ' } as never,
        { latitude: 34, longitude: -118, formattedAddress: '1 main st' } as never,
      ),
    ).toBe(true);
  });
});
