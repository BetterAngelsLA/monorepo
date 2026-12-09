import { mergeHmisPagesHmis } from './paginationHmis';

describe('mergeHmisPagesHmis', () => {
  it('merges pages and keeps the first occurrence of an id', () => {
    const merged = mergeHmisPagesHmis(
      [
        { data: { items: [{ id: 1 }, { id: 2 }] } },
        { data: { items: [{ id: 2 }, { id: 3 }] } },
      ],
      (item) => String(item.id),
    );

    expect(merged).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  });

  it('returns an empty list without pages', () => {
    expect(mergeHmisPagesHmis(undefined, String)).toEqual([]);
  });
});
