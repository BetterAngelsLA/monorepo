import { describe, expect, it } from 'vitest';
import {
  buildSortOptions,
  isSortableColumn,
  SORT_FIELD_MAP,
} from './shelterSortConfig';

describe('shelterSortConfig', () => {
  it('maps each sortable column to its backend order field', () => {
    expect(SORT_FIELD_MAP).toEqual({
      name: 'name',
      status: 'status',
      organization: 'organization',
      capacity: 'bedCount',
      id: 'id',
      updatedAt: 'updatedAt',
    });
  });

  it('recognizes only sortable columns', () => {
    expect(isSortableColumn('capacity')).toBe(true);
    expect(isSortableColumn('id')).toBe(true);
    expect(isSortableColumn('spa')).toBe(false);
    expect(isSortableColumn('address')).toBe(false);
  });

  it('builds both directions for exactly the columns it is given', () => {
    expect(buildSortOptions(['name', 'capacity'])).toEqual([
      { label: 'Name: Ascending', value: 'name-asc' },
      { label: 'Name: Descending', value: 'name-desc' },
      { label: 'Capacity: Low to High', value: 'capacity-asc' },
      { label: 'Capacity: High to Low', value: 'capacity-desc' },
    ]);
  });
});
