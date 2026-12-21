import { useSortable } from '@dnd-kit/react/sortable';
import { mergeCss } from '@monorepo/react/shared';
import type { ReactNode } from 'react';
import { useMemo, useRef } from 'react';
import { isSortableColumn } from '../../atoms/shelterSortConfig';
import type { Shelter } from '../../types/shelter';
import { Table, type SortDirection, type TableColumn } from '../base-ui/table';
import {
  ColumnHeader,
  type ColumnHeaderProps,
} from '../base-ui/table/header/ColumnHeader';
import { ColumnDragProvider } from './ColumnDragProvider';
import { ScrollEdgeShadow } from './ScrollEdgeShadow';
import type { ShelterColumn, ShelterColumnKey } from './shelterColumns';

type ShelterTableProps = {
  rows: Shelter[];
  columns: ShelterColumn[];
  /** Move a column to another column's position. */
  onMoveColumn: (key: ShelterColumnKey, targetKey: ShelterColumnKey) => void;
  onRowClick?: (shelter: Shelter) => void;
  loading?: boolean;
  busy?: boolean;
  loadingState?: ReactNode;
  emptyState?: ReactNode;
  className?: string;
  /** Controlled sort column key (matches a sortable column's `key`). */
  sortColumn?: string | null;
  /** Controlled sort direction. */
  sortDirection?: SortDirection;
  /** Called when the user clicks a sortable column header. */
  onSortChange?: (
    column: string | null,
    direction: SortDirection | null,
  ) => void;
};

/** Narrower on phones so the scrolling columns keep some room. */
const FROZEN_WIDTH = 'clamp(150px, 40cqw, 290px)';

const FROZEN_CSS =
  'sticky left-0 z-10 border-r border-neutral-90 bg-white shadow-[6px_0_10px_-8px_rgba(30,51,66,0.35)]';

function toTableColumn(
  column: ShelterColumn,
  sortableIndex: number,
): TableColumn<Shelter> {
  const { key, label, minWidth, frozen, cellClassName, render } = column;
  const sortable = isSortableColumn(key);

  return {
    key,
    label,
    width: frozen ? FROZEN_WIDTH : `minmax(${minWidth}px, ${minWidth}fr)`,
    headerClassName: mergeCss([
      'justify-self-stretch px-3 py-2.5',
      frozen && FROZEN_CSS,
      !frozen && 'select-none hover:bg-neutral-99',
    ]),
    cellClassName: mergeCss([
      'px-3 py-3 leading-5 text-neutral-20 wrap-break-word',
      frozen && [FROZEN_CSS, 'font-medium group-hover:bg-neutral-99'],
      cellClassName,
    ]),
    render,
    sortable,
    renderHeader: (headerProps) =>
      frozen ? (
        <ColumnHeader {...headerProps} />
      ) : (
        <SortableShelterHeader {...headerProps} index={sortableIndex} />
      ),
  };
}

function SortableShelterHeader({
  index,
  ...headerProps
}: ColumnHeaderProps<Shelter> & { index: number }) {
  const { ref, handleRef } = useSortable({
    id: String(headerProps.column.key),
    index,
  });

  return (
    <ColumnHeader
      {...headerProps}
      headerRef={ref}
      dragHandleRef={handleRef}
      dragHandleLabel={`Reorder ${
        typeof headerProps.column.label === 'string'
          ? headerProps.column.label
          : headerProps.column.key
      }`}
    />
  );
}

/** Table state that stays centered in view while the columns scroll. */
function StickyState({ children }: { children: ReactNode }) {
  return <div className="sticky left-0 w-[100cqw]">{children}</div>;
}

export function ShelterTable(props: ShelterTableProps) {
  const {
    rows,
    columns,
    onMoveColumn,
    onRowClick,
    loading,
    busy,
    loadingState,
    emptyState,
    className,
    sortColumn,
    sortDirection,
    onSortChange,
  } = props;

  const scrollRef = useRef<HTMLDivElement>(null);

  const sortableKeys = useMemo(
    () =>
      columns.filter((column) => !column.frozen).map((column) => column.key),
    [columns],
  );
  const tableColumns = useMemo(
    () =>
      columns.map((column) =>
        toTableColumn(column, sortableKeys.indexOf(column.key)),
      ),
    [columns, sortableKeys],
  );

  // Each row is its own grid, so columns only line up when every row gets the
  // same explicit width instead of sizing to its content.
  const scrollingWidth = columns
    .filter((column) => !column.frozen)
    .reduce((total, column) => total + column.minWidth, 0);

  return (
    <ColumnDragProvider keys={sortableKeys} onMove={onMoveColumn}>
      <div className={mergeCss(['relative', className])}>
        <div
          ref={scrollRef}
          className={mergeCss([
            // Keep keyboard focus out from under the frozen header and column.
            'scroll-pt-10 md:scroll-pl-72',
            // Scrolls inside the window so the sideways scrollbar and the column
            // headers stay in reach on a full page of rows.
            '@container max-h-[max(20rem,calc(100dvh-17rem))] overflow-auto rounded-xl border border-neutral-90',
          ])}
        >
          <Table<Shelter>
            columns={tableColumns}
            rows={rows}
            getRowKey={(shelter) => shelter.id}
            onRowClick={onRowClick}
            loading={loading}
            busy={busy}
            loadingState={<StickyState>{loadingState}</StickyState>}
            emptyState={<StickyState>{emptyState}</StickyState>}
            sortColumn={sortColumn}
            sortDirection={sortDirection}
            onSortChange={onSortChange}
            tableStyle={{
              minWidth: `calc(${FROZEN_WIDTH} + ${scrollingWidth}px)`,
            }}
            wrapperClassName="rounded-none"
            headerClassName="sticky top-0 z-20 items-stretch border-b border-neutral-90 bg-white px-0 py-0 text-sm text-neutral-40"
            labelClassName="whitespace-nowrap text-sm"
            rowClassName="group items-stretch px-0 py-0"
          />
        </div>
        <ScrollEdgeShadow scrollRef={scrollRef} />
      </div>
    </ColumnDragProvider>
  );
}
