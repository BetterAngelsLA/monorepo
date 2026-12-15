import type { CSSProperties, ReactNode } from 'react';
import type { ColumnHeaderProps } from './header/ColumnHeader';
import type { TableRowClickHandler } from './TableRow';
import type { ColumnFilterOption } from './header/ColumnFilter';

export type SortDirection = 'asc' | 'desc';

export type TableHeaderRenderProps<TItem> = ColumnHeaderProps<TItem> & {
  columnIndex: number;
};

export type TableColumn<TItem> = {
  key: string;
  label: ReactNode;
  width?: string;
  headerClassName?: string;
  labelClassName?: string;
  cellClassName?: string;
  render: (item: TItem) => ReactNode;
  /** Optional custom header renderer, e.g. to attach dnd-kit sortable refs. */
  renderHeader?: (props: TableHeaderRenderProps<TItem>) => ReactNode;
  /**
   * Marks the column sortable when the caller owns row order (controlled
   * sorting). For client-side sorting, also provide {@link sortValue}.
   */
  sortable?: boolean;
  /** Extracts a string or number from an item for client-side comparison. */
  sortValue?: (item: TItem) => string | number;
  /** When provided, the column becomes filterable with a text input below its header. */
  filterValue?: (item: TItem) => string;
  /**
   * Explicit filter options shown as clickable chips in the column filter
   * popover. Use for custom ordering, labels different from raw values, or
   * limiting which options appear.
   */
  filterOptions?: ColumnFilterOption[];
  /**
   * When `true` and {@link filterOptions} is not set, unique values are
   * auto-derived from row data. Only enable for low-cardinality columns
   * (e.g. status enums with 2–10 values).
   */
  autoFilterOptions?: boolean;
  /**
   * Transforms a raw filter value into its display label in the filter
   * popover pills. Mirrors the column's {@link render} formatting so pills
   * look consistent with cell values (e.g. `(v) => v.toLowerCase()`).
   * Applied to both auto-derived and explicit {@link filterOptions}.
   */
  renderFilterOption?: (value: string) => string;
};

export type TableProps<TItem, TRowObject = TItem> = {
  columns: TableColumn<TItem>[];
  rows: TItem[];
  getRowKey: (item: TItem, index: number) => string;
  getRowObject?: (item: TItem, index: number) => TRowObject;
  getRowSlot?: (rowObject: TRowObject, item: TItem, index: number) => ReactNode;
  trailingHeader?: ReactNode;
  trailingColumnWidth?: string;
  onRowClick?: TableRowClickHandler<TRowObject>;
  onDelete?: (rowObject: TRowObject, rowIndex: number) => void;
  loading?: boolean;
  loadingState?: ReactNode;
  emptyState?: ReactNode;
  wrapperClassName?: string;
  headerClassName?: string;
  headerInsetClassName?: string;
  labelClassName?: string;
  rowClassName?: string;
  rowInsetClassName?: string;
  tableStyle?: CSSProperties;
  headerStyle?: CSSProperties;
  rowStyle?: CSSProperties;
  /** Controlled sort column key. */
  sortColumn?: string | null;
  /** Controlled sort direction. */
  sortDirection?: SortDirection;
  /** Called when the user clicks a sortable column header. */
  onSortChange?: (
    column: string | null,
    direction: SortDirection | null,
  ) => void;
  /** Controlled filter values keyed by column key. */
  filters?: Record<string, string>;
  /** Called when a filter input value changes. */
  onFilterChange?: (columnKey: string, value: string) => void;
};
