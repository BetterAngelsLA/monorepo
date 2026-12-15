import { mergeCss } from '@monorepo/react/shared';
import { Columns3, GripVertical } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../base-ui/buttons';
import { MenuPanel } from '../base-ui/dropdown/MenuPanel';
import { usePortalPosition } from '../base-ui/dropdown/usePortalPosition';
import type { ShelterColumn, ShelterColumnKey } from './shelterColumns';
import { useColumnDrag } from './useColumnDrag';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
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
  const [announcement, setAnnouncement] = useState('');
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setIsOpen(false);
    setAnnouncement('');
  }, []);
  const menuPos = usePortalPosition(anchorRef, isOpen, close, menuRef);

  const getRows = useCallback(() => listRef.current?.children ?? [], []);
  const { draggingKey, startDrag } = useColumnDrag({
    axis: 'y',
    columns,
    getElements: getRows,
    onMove,
  });

  const movableColumns = columns.filter((column) => !column.frozen);

  // The panel is portaled to the end of the page, so move focus into it.
  useEffect(() => {
    if (!isOpen) return;
    menuRef.current
      ?.querySelector<HTMLInputElement>('input:not(:disabled)')
      ?.focus({ preventScroll: true });
  }, [isOpen]);

  function handleHandleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    column: ShelterColumn,
  ) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();

    const step = event.key === 'ArrowUp' ? -1 : 1;
    const position = movableColumns.indexOf(column) + step;
    const target = movableColumns[position];
    if (!target) return;

    onMove(column.key, target.key);
    setAnnouncement(
      `${column.label} moved to position ${position + 1} of ${movableColumns.length}`,
    );

    // Moving the row in the DOM can drop focus.
    const handle = event.currentTarget;
    requestAnimationFrame(() => handle.focus());
  }

  function closeAndRefocus() {
    close();
    anchorRef.current?.querySelector('button')?.focus();
  }

  return (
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
              <div ref={listRef} className="flex flex-col">
                {columns.map((column) => (
                  <div
                    key={column.key}
                    onPointerDown={(e) => startDrag(e, column)}
                    className={mergeCss([
                      'flex shrink-0 select-none items-center rounded-lg text-sm text-neutral-20',
                      !column.frozen && 'hover:bg-neutral-99',
                      draggingKey === column.key && 'bg-primary-95',
                    ])}
                  >
                    <label
                      className={mergeCss([
                        'flex min-h-10 grow items-center gap-3 pl-3',
                        column.frozen ? 'text-neutral-40' : 'cursor-grab',
                        draggingKey && 'cursor-grabbing',
                      ])}
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns.includes(column)}
                        disabled={column.frozen}
                        onChange={() => onToggle(column.key)}
                        className="size-4 accent-primary-60"
                      />
                      {column.label}
                      {column.frozen && ' (always first)'}
                    </label>
                    {!column.frozen && (
                      <button
                        type="button"
                        aria-label={`Reorder ${column.label}`}
                        title="Drag, or use the up and down arrow keys"
                        onKeyDown={(e) => handleHandleKeyDown(e, column)}
                        className={mergeCss([
                          'flex size-10 shrink-0 touch-none items-center justify-center rounded-lg text-neutral-50 hover:text-neutral-20',
                          draggingKey ? 'cursor-grabbing' : 'cursor-grab',
                        ])}
                      >
                        <GripVertical size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onReset}
                className="mt-1 min-h-10 shrink-0 cursor-pointer border-t border-neutral-90 px-3 text-left text-sm font-medium text-primary-dark"
              >
                Reset to default
              </button>
              <span role="status" className="sr-only">
                {announcement}
              </span>
            </div>
          </MenuPanel>,
          document.body,
        )}
    </div>
  );
}
