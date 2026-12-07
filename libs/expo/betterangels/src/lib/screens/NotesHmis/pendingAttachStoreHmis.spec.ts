import * as SecureStore from 'expo-secure-store';
import {
  clearPendingAttachHmis,
  getPendingAttachHmis,
  storePendingAttachHmis,
  type TPendingAttach,
} from './pendingAttachHmis';

vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'after-first-unlock',
  setItemAsync: vi.fn(),
  getItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

const host = 'https://clarity.test';
const expected = { clientHmisId: 'client-1', hmisBaseUrl: host };
const pending: TPendingAttach = {
  clientHmisId: 'client-1',
  hmisBaseUrl: host,
  noteHmisId: 'note-1',
  createdAt: Date.now(),
  steps: [
    {
      key: 'location',
      location: { latitude: 1, longitude: 2, formattedAddress: 'x' },
    },
  ],
};

describe('pendingAttachHmis storage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stores under a note-scoped key and reads it back', async () => {
    const set = vi.mocked(SecureStore.setItemAsync);
    const get = vi.mocked(SecureStore.getItemAsync);
    set.mockResolvedValue(undefined);
    get.mockResolvedValue(JSON.stringify(pending));

    await expect(storePendingAttachHmis(pending)).resolves.toBe(true);
    expect(set.mock.calls[0][0]).toContain('6e6f74652d31');
    expect(set.mock.calls[0][0]).toContain(
      '68747470733a2f2f636c61726974792e74657374',
    );

    await expect(getPendingAttachHmis('note-1', expected)).resolves.toEqual(
      pending,
    );
    expect(get.mock.calls[0][0]).toBe(set.mock.calls[0][0]);
  });

  it('does not hand over or delete a record for another client', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify(pending),
    );
    vi.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);

    await expect(
      getPendingAttachHmis('note-1', {
        clientHmisId: 'client-2',
        hmisBaseUrl: host,
      }),
    ).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  it('does not hand over or delete a record for another Clarity host', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify(pending),
    );
    vi.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);

    await expect(
      getPendingAttachHmis('note-1', {
        clientHmisId: 'client-1',
        hmisBaseUrl: 'https://other-clarity.test',
      }),
    ).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  it('reads the exact pre-host key for an id with unsafe characters', async () => {
    const legacy = { ...pending, noteHmisId: 'note/1' };
    const get = vi.mocked(SecureStore.getItemAsync);
    vi.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
    vi.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);
    get.mockImplementation((key: string) =>
      Promise.resolve(
        key === 'hmis.pending-note-attach.note_2f_1'
          ? JSON.stringify(legacy)
          : null,
      ),
    );

    await expect(
      getPendingAttachHmis('note/1', {
        clientHmisId: 'client-1',
        hmisBaseUrl: host,
      }),
    ).resolves.toEqual(legacy);
    expect(get).toHaveBeenCalledWith('hmis.pending-note-attach.note_2f_1');
  });

  it('migrates a legacy host-less record onto the current host key', async () => {
    const { hmisBaseUrl: _host, ...legacy } = pending;
    const set = vi.mocked(SecureStore.setItemAsync);
    const get = vi.mocked(SecureStore.getItemAsync);
    const del = vi.mocked(SecureStore.deleteItemAsync);
    set.mockResolvedValue(undefined);
    del.mockResolvedValue(undefined);
    get.mockImplementation((key: string) =>
      Promise.resolve(key.includes('2e') ? null : JSON.stringify(legacy)),
    );

    await expect(getPendingAttachHmis('note-1', expected)).resolves.toEqual(
      pending,
    );
    expect(set).toHaveBeenCalledWith(
      expect.stringContaining('68747470733a2f2f636c61726974792e74657374'),
      expect.stringContaining('"hmisBaseUrl":"https://clarity.test"'),
      { keychainAccessible: 'after-first-unlock' },
    );
    expect(del).toHaveBeenCalled();
    expect(
      del.mock.calls.every(
        ([key]) =>
          !String(key).includes('68747470733a2f2f636c61726974792e74657374'),
      ),
    ).toBe(true);
  });

  it('reports a store failure without throwing', async () => {
    vi.mocked(SecureStore.setItemAsync).mockRejectedValue(new Error('nope'));

    await expect(storePendingAttachHmis(pending)).resolves.toBe(false);
  });

  it('ignores malformed stored data', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue('not json');

    await expect(getPendingAttachHmis('note-1', expected)).resolves.toBeNull();
  });

  it('ignores a record with an unknown step', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify({
        ...pending,
        steps: [{ key: 'made-up', value: 1 }],
      }),
    );

    await expect(getPendingAttachHmis('note-1', expected)).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      expect.stringContaining('6e6f74652d31'),
    );
  });

  it('prunes a record older than a week', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify({
        ...pending,
        createdAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
      }),
    );

    await expect(getPendingAttachHmis('note-1', expected)).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      expect.stringContaining('6e6f74652d31'),
    );
  });

  it('clears the note-scoped record once', async () => {
    vi.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);

    await clearPendingAttachHmis('note-1', host);

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(2);
    const keys = vi
      .mocked(SecureStore.deleteItemAsync)
      .mock.calls.map((call) => String(call[0]));
    expect(keys.some((key) => key.includes('note-1'))).toBe(true);
    expect(keys.some((key) => key.includes('6e6f74652d31'))).toBe(true);
  });
});
