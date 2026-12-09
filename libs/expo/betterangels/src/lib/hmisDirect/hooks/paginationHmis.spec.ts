import { mergeHmisPagesHmis } from './paginationHmis';

describe('mergeHmisPagesHmis', () => {
  it('merges pages and keeps the first occurrence of an id', () => {
    const merged = mergeHmisPagesHmis(
      [
        {
          data: {
            items: [
              { id: 1, label: 'first' },
              { id: 2, label: 'page-1' },
            ],
          },
        },
        {
          data: {
            items: [
              { id: 2, label: 'page-2' },
              { id: 3, label: 'third' },
            ],
          },
        },
      ],
      (item) => String(item.id),
    );

    expect(merged).toEqual([
      { id: 1, label: 'first' },
      { id: 2, label: 'page-1' },
      { id: 3, label: 'third' },
    ]);
  });

  it('returns an empty list without pages', () => {
    expect(mergeHmisPagesHmis(undefined, String)).toEqual([]);
  });
});
