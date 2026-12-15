import { mergeCss } from '@monorepo/react/shared';
import { GripVertical } from 'lucide-react';
import type { PointerEvent, ReactNode } from 'react';
import { useCallback, useMemo, useRef } from 'react';
import type { Shelter } from '../../types/shelter';
import { Table, type SortDirection, type TableColumn } from '../base-ui/table';
import type { ShelterColumn, ShelterColumnKey } from './shelterColumns';
import { useColumnDrag } from './useColumnDrag';

type ShelterTableProps = {
  rows: Shelter[];
  columns: ShelterColumn[];
  /** Move a column to another column's position. */
  onMoveColumn: (key: ShelterColumnKey, targetKey: ShelterColumnKey) => void;
  onRowClick?: (shelter: Shelter) => void;
  loading?: boolean;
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

/**
 * Header text with a drag icon. Pointer only: the Columns menu offers the same
 * reordering with keyboard support.
 */
function DraggableLabel({
  description,
  children,
}: {
  description?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={[description, 'Drag to reorder'].filter(Boolean).join('\n')}
      className="-ml-1.5 inline-flex items-center gap-0.5"
    >
      <GripVertical
        size={14}
        aria-hidden="true"
        className="shrink-0 text-neutral-70"
      />
      {children}
    </span>
  );
}

function toTableColumn(
  column: ShelterColumn,
  isDragging: boolean,
): TableColumn<Shelter> {
  const {
    key,
    label,
    description,
    minWidth,
    sortable,
    frozen,
    cellClassName,
    render,
  } = column;

  return {
    key,
    label: frozen ? (
      label
    ) : (
      <DraggableLabel description={description}>{label}</DraggableLabel>
    ),
    width: frozen ? FROZEN_WIDTH : `minmax(${minWidth}px, ${minWidth}fr)`,
    headerClassName: mergeCss([
      'justify-self-stretch px-3 py-2.5',
      frozen && FROZEN_CSS,
      !frozen && 'cursor-grab select-none hover:bg-neutral-99',
      isDragging && 'cursor-grabbing bg-primary-95 hover:bg-primary-95',
    ]),
    cellClassName: mergeCss([
      'px-3 py-3 leading-5 text-neutral-20 wrap-break-word',
      frozen && [FROZEN_CSS, 'font-medium group-hover:bg-neutral-99'],
      cellClassName,
      isDragging && 'bg-neutral-99',
    ]),
    render,
    // The server owns row order; this only marks the header as sortable.
    sortValue: sortable ? () => '' : undefined,
  };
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
    loadingState,
    emptyState,
    className,
    sortColumn,
    sortDirection,
    onSortChange,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);

  const getHeaders = useCallback(
    () =>
      Array.from(
        containerRef.current?.querySelectorAll('[role="columnheader"]') ?? [],
      ),
    [],
  );
  const { draggingKey, startDrag } = useColumnDrag({
    axis: 'x',
    columns,
    getElements: getHeaders,
    onMove: onMoveColumn,
  });

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    const { target } = event;
    if (!(target instanceof Element)) return;

    const header = target.closest('[role="columnheader"]');
    if (!header) return;
    startDrag(event, columns[getHeaders().indexOf(header)]);
  }

  const tableColumns = useMemo(
    () =>
      columns.map((column) =>
        toTableColumn(column, column.key === draggingKey),
      ),
    [columns, draggingKey],
  );

  // Each row is its own grid, so columns only line up when every row gets the
  // same explicit width instead of sizing to its content.
  const scrollingWidth = columns
    .filter((column) => !column.frozen)
    .reduce((total, column) => total + column.minWidth, 0);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      className={mergeCss([
        // Keep keyboard focus out from under the frozen header and column.
        'scroll-pt-10 md:scroll-pl-72',
        // Scrolls inside the window so the sideways scrollbar and the column
        // headers stay in reach on a full page of rows.
        '@container max-h-[max(20rem,calc(100dvh-17rem))] overflow-auto rounded-xl border border-neutral-90',
        className,
      ])}
    >
      <Table<Shelter>
        columns={tableColumns}
        rows={rows}
        getRowKey={(shelter) => shelter.id}
        onRowClick={onRowClick}
        loading={loading}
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
  );
}
