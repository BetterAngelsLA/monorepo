import { fetchAllPagesHmisDirect } from './fetchAllPagesHmisDirect';

const page = (items: number[], next: boolean) => ({
  data: {
    items,
    _links: next ? { next: { href: 'next' } } : {},
  },
  debugInfo: {},
});

describe('fetchAllPagesHmisDirect', () => {
  it('follows _links.next until the last page', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(page([1, 2], true))
      .mockResolvedValueOnce(page([3], false));

    await expect(fetchAllPagesHmisDirect(fetchPage)).resolves.toEqual([
      1, 2, 3,
    ]);
    expect(fetchPage).toHaveBeenNthCalledWith(1, 1);
    expect(fetchPage).toHaveBeenNthCalledWith(2, 2);
  });
});

describe('fetchAllPagesHmisDirect guard', () => {
  it('stops with the pages already collected on a broken next link', async () => {
    const page = (items: number[]) => ({
      data: { items, _links: { next: { href: 'next' } } },
      debugInfo: {},
    });
    const fetchPage = vi.fn().mockResolvedValue(page([1]));

    await expect(fetchAllPagesHmisDirect(fetchPage)).resolves.toHaveLength(100);
    expect(fetchPage).toHaveBeenCalledTimes(100);
  });
});
