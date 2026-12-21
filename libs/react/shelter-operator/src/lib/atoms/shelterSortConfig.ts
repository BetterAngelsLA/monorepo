import type { ShelterOrder } from '@monorepo/ba-platform/types';

type SortFieldConfig = {
  field: keyof ShelterOrder;
  ascendingLabel: string;
  descendingLabel: string;
};

/** One source of truth for the sortable columns, backend fields and labels. */
export const SHELTER_SORT_FIELDS = {
  name: {
    field: 'name',
    ascendingLabel: 'Name: Ascending',
    descendingLabel: 'Name: Descending',
  },
  status: {
    field: 'status',
    ascendingLabel: 'Status: Ascending',
    descendingLabel: 'Status: Descending',
  },
  organization: {
    field: 'organization',
    ascendingLabel: 'Organization: A to Z',
    descendingLabel: 'Organization: Z to A',
  },
  capacity: {
    field: 'bedCount',
    ascendingLabel: 'Capacity: Low to High',
    descendingLabel: 'Capacity: High to Low',
  },
  id: {
    field: 'id',
    ascendingLabel: 'ID: Low to High',
    descendingLabel: 'ID: High to Low',
  },
  updatedAt: {
    field: 'updatedAt',
    ascendingLabel: 'Last updated: Oldest first',
    descendingLabel: 'Last updated: Newest first',
  },
} as const satisfies Record<string, SortFieldConfig>;

export type SortableColumn = keyof typeof SHELTER_SORT_FIELDS;

export const SORT_FIELD_MAP: Record<SortableColumn, keyof ShelterOrder> = {
  name: SHELTER_SORT_FIELDS.name.field,
  status: SHELTER_SORT_FIELDS.status.field,
  organization: SHELTER_SORT_FIELDS.organization.field,
  capacity: SHELTER_SORT_FIELDS.capacity.field,
  id: SHELTER_SORT_FIELDS.id.field,
  updatedAt: SHELTER_SORT_FIELDS.updatedAt.field,
};

export function isSortableColumn(key: string): key is SortableColumn {
  return key in SHELTER_SORT_FIELDS;
}

/** Sort options for the sortable columns the user can currently see. */
export function buildSortOptions(
  visibleSortColumns: readonly SortableColumn[],
) {
  return visibleSortColumns.flatMap((column) => {
    const { ascendingLabel, descendingLabel } = SHELTER_SORT_FIELDS[column];
    return [
      { label: ascendingLabel, value: `${column}-asc` },
      { label: descendingLabel, value: `${column}-desc` },
    ];
  });
}
