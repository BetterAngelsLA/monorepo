import { DragDropProvider } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { mergeCss } from '@monorepo/react/shared';
import { Columns3, GripVertical } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ref } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../base-ui/buttons';
import { MenuPanel } from '../base-ui/dropdown/MenuPanel';
import { usePortalPosition } from '../base-ui/dropdown/usePortalPosition';
import { getColumnMove } from './columnMove';
import type { ShelterColumn, ShelterColumnKey } from './shelterColumns';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  );
}

type SortableColumnRowProps = {
  column: ShelterColumn;
  index: number;
  visible: boolean;
  onToggle: (key: ShelterColumnKey) => void;
};

function ColumnRow({
  column,
  visible,
  onToggle,
  rowRef,
  handleRef,
  isDragging = false,
}: {
  column: ShelterColumn;
  visible: boolean;
  onToggle: (key: ShelterColumnKey) => void;
  rowRef?: Ref<HTMLDivElement>;
  handleRef?: Ref<HTMLButtonElement>;
  isDragging?: boolean;
}) {
  return (
    <div
      ref={rowRef}
      className={mergeCss([
        'flex shrink-0 select-none items-center rounded-lg text-sm text-neutral-20',
        !column.frozen && 'hover:bg-neutral-99',
        isDragging && 'bg-primary-95',
      ])}
    >
      <label
        className={mergeCss([
          'flex min-h-10 grow items-center gap-3 pl-3',
          column.frozen && 'text-neutral-40',
        ])}
      >
        <input
          type="checkbox"
          checked={visible}
          disabled={column.frozen}
          onChange={() => onToggle(column.key)}
          className="size-4 accent-primary-60"
        />
        {column.label}
        {column.frozen && ' (always first)'}
      </label>
      {!column.frozen && handleRef && (
        <button
          ref={handleRef}
          type="button"
          aria-label={`Reorder ${column.label}`}
          title="Drag, or press Space to pick up and use the arrow keys"
          className={mergeCss([
            'flex size-10 shrink-0 touch-none items-center justify-center rounded-lg text-neutral-50 hover:text-neutral-20',
            isDragging ? 'cursor-grabbing' : 'cursor-grab',
          ])}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function SortableColumnRow({
  column,
  index,
  visible,
  onToggle,
}: SortableColumnRowProps) {
  const { ref, handleRef, isDragging } = useSortable({
    id: String(column.key),
    index,
  });

  return (
    <ColumnRow
      column={column}
      visible={visible}
      onToggle={onToggle}
      rowRef={ref}
      handleRef={handleRef}
      isDragging={isDragging}
    />
  );
}

type TProps = {
  /** Every column, in the user's order. */
  columns: ShelterColumn[];
  visibleColumns: ShelterColumn[];
  onToggle: (key: ShelterColumnKey) => void;
  /** Move a column to another column's position. */
  onMove: (key: ShelterColumnKey, targetKey: ShelterColumnKey) => void;
  onReset: () => void;
  className?: string;
};

export function ShelterColumnsMenu(props: TProps) {
  const { columns, visibleColumns, onToggle, onMove, onReset, className } =
    props;

  const [isOpen, setIsOpen] = useState(false);
  const sortableColumns = columns.filter((column) => !column.frozen);
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);
  const menuPos = usePortalPosition(anchorRef, isOpen, close, menuRef);

  // The panel is portaled to the end of the page, so move focus into it.
  useEffect(() => {
    if (!isOpen) return;
    menuRef.current
      ?.querySelector<HTMLInputElement>('input:not(:disabled)')
      ?.focus({ preventScroll: true });
  }, [isOpen]);

  function closeAndRefocus() {
    close();
    anchorRef.current?.querySelector('button')?.focus();
  }

  return (
    <DragDropProvider
      onDragEnd={(event) => {
        const move = getColumnMove(
          sortableColumns.map((column) => column.key),
          event,
        );
        if (move) onMove(move.from, move.to);
      }}
    >
      <div ref={anchorRef} className={mergeCss(['relative w-fit', className])}>
        <Button
          variant="primary"
          leftIcon={<Columns3 size={20} />}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
        >
          Columns ({visibleColumns.length} of {columns.length})
        </Button>

        {isOpen &&
          createPortal(
            <MenuPanel
              menuRef={menuRef}
              menuPos={menuPos}
              onClose={close}
              align="right"
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Choose and reorder columns"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    closeAndRefocus();
                    return;
                  }

                  if (e.key !== 'Tab') return;

                  const focusable = getFocusableElements(e.currentTarget);
                  if (focusable.length === 0) return;

                  const first = focusable[0];
                  const last = focusable[focusable.length - 1];
                  if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                  } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                  }
                }}
                className="flex max-h-[70vh] w-64 flex-col overflow-y-auto p-2"
              >
                <div className="flex flex-col">
                  {columns.map((column) =>
                    column.frozen ? (
                      <ColumnRow
                        key={column.key}
                        column={column}
                        visible={visibleColumns.includes(column)}
                        onToggle={onToggle}
                      />
                    ) : (
                      <SortableColumnRow
                        key={column.key}
                        column={column}
                        index={sortableColumns.indexOf(column)}
                        visible={visibleColumns.includes(column)}
                        onToggle={onToggle}
                      />
                    ),
                  )}
                </div>
                <button
                  type="button"
                  onClick={onReset}
                  className="mt-1 min-h-10 shrink-0 cursor-pointer border-t border-neutral-90 px-3 text-left text-sm font-medium text-primary-dark"
                >
                  Reset to default
                </button>
              </div>
            </MenuPanel>,
            document.body,
          )}
      </div>
    </DragDropProvider>
  );
}
