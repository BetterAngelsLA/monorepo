import { clearAllPendingAttachHmis } from './pendingAttachHmis';

const mocks = vi.hoisted(() => ({
  getItem: vi.fn(),
  removeItem: vi.fn(),
  deleteItem: vi.fn(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: mocks.getItem,
    removeItem: mocks.removeItem,
  },
}));

vi.mock('expo-secure-store', () => ({
  deleteItemAsync: mocks.deleteItem,
}));

describe('clearAllPendingAttachHmis', () => {
  beforeEach(() => vi.clearAllMocks());

  it('erases host-scoped and bare-id index entries, then the index', async () => {
    const scopedKey = 'hmis.pending-note-attach.686f7374.6e6f74652d31';
    mocks.getItem.mockResolvedValue(JSON.stringify([scopedKey, 'note/1']));

    await clearAllPendingAttachHmis();

    expect(mocks.deleteItem).toHaveBeenCalledWith(scopedKey);
    expect(mocks.deleteItem).toHaveBeenCalledWith(
      'hmis.pending-note-attach.note_2f_1',
    );
    expect(mocks.removeItem).toHaveBeenCalledWith(
      'hmis.pending-note-attach.index',
    );
  });
});
