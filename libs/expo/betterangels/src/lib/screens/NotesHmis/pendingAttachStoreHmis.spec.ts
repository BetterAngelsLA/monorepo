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

const pending: TPendingAttach = {
  clientHmisId: 'client-1',
  hmisBaseUrl: 'https://clarity.test',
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
    expect(set.mock.calls[0][0]).toContain('note-1');

    await expect(getPendingAttachHmis('note-1')).resolves.toEqual(pending);
  });

  it('refuses a record for another client or Clarity host', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify(pending),
    );
    vi.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);

    await expect(
      getPendingAttachHmis('note-1', {
        clientHmisId: 'client-2',
        hmisBaseUrl: 'https://clarity.test',
      }),
    ).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
  });

  it('reports a store failure without throwing', async () => {
    vi.mocked(SecureStore.setItemAsync).mockRejectedValue(new Error('nope'));

    await expect(storePendingAttachHmis(pending)).resolves.toBe(false);
  });

  it('ignores malformed stored data', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue('not json');

    await expect(getPendingAttachHmis('note-1')).resolves.toBeNull();
  });

  it('ignores a record with an unknown step', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify({
        ...pending,
        steps: [{ key: 'made-up', value: 1 }],
      }),
    );

    await expect(getPendingAttachHmis('note-1')).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      expect.stringContaining('note-1'),
    );
  });

  it('prunes a record older than a week', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(
      JSON.stringify({ ...pending, createdAt: Date.now() - 8 * 24 * 60 * 60 * 1000 }),
    );

    await expect(getPendingAttachHmis('note-1')).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      expect.stringContaining('note-1'),
    );
  });

  it('clears the note-scoped record once', async () => {
    vi.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);

    await clearPendingAttachHmis('note-1');

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      expect.stringContaining('note-1'),
    );
  });
});
