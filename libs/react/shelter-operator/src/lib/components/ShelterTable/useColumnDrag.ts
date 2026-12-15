import {
  useCallback,
  useLayoutEffect,
  useState,
  type PointerEvent,
} from 'react';
import type { ShelterColumn, ShelterColumnKey } from './shelterColumns';

/** Movement before a press counts as a drag, so clicks still click. */
const DRAG_THRESHOLD_PX = 4;

type Drag = {
  key: ShelterColumnKey;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
};

const SCROLL_EDGE_PX = 32;
const SCROLL_STEP_PX = 12;

function getScrollParent(element: Element | undefined): HTMLElement | null {
  let node = element?.parentElement ?? null;

  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(`${style.overflowX} ${style.overflowY}`)) {
      return node;
    }
    node = node.parentElement;
  }

  return null;
}

function autoScrollElement(
  element: Element | undefined,
  axis: 'x' | 'y',
  event: globalThis.PointerEvent,
) {
  const scrollParent = getScrollParent(element);
  if (!scrollParent) return;

  const rect = scrollParent.getBoundingClientRect();
  const isX = axis === 'x';
  const position = isX ? event.clientX : event.clientY;
  const start = isX ? rect.left : rect.top;
  const end = isX ? rect.right : rect.bottom;

  if (position > end - SCROLL_EDGE_PX) {
    if (isX) scrollParent.scrollLeft += SCROLL_STEP_PX;
    else scrollParent.scrollTop += SCROLL_STEP_PX;
  } else if (position < start + SCROLL_EDGE_PX) {
    if (isX) scrollParent.scrollLeft -= SCROLL_STEP_PX;
    else scrollParent.scrollTop -= SCROLL_STEP_PX;
  }
}

type TParams = {
  axis: 'x' | 'y';
  /** Columns in their on-screen order. */
  columns: ShelterColumn[];
  /** On-screen elements for `columns`, in the same order. */
  getElements: () => ArrayLike<Element>;
  /** Move a column to another column's position. */
  onMove: (key: ShelterColumnKey, targetKey: ShelterColumnKey) => void;
};

/**
 * Swallow the click the browser fires on release, so a drag never sorts or
 * toggles. Some releases fire no click, so the next press or key also ends the
 * wait; otherwise it would swallow a real click later.
 */
function suppressNextClick() {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const stop = () => controller.abort();

  window.addEventListener(
    'click',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      stop();
    },
    options,
  );
  window.addEventListener('pointerdown', stop, options);
  window.addEventListener('keydown', stop, options);
}

/**
 * Drag a column to a new position, along either axis.
 *
 * Uses pointer events rather than HTML drag-and-drop, which ignores touch. They
 * are tracked on the window because the dragged element moves in the DOM.
 */
export function useColumnDrag(params: TParams) {
  const { axis, columns, getElements, onMove } = params;

  const [drag, setDrag] = useState<Drag | null>(null);

  // A layout effect, so the listeners never see a new DOM order with the old
  // `columns`.
  useLayoutEffect(() => {
    if (!drag) return;

    const handleMove = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;

      // The release can be missed, such as outside the window. Pointer capture
      // would not help, as moving the captured element in the DOM drops it.
      if (event.buttons === 0) {
        setDrag(null);
        return;
      }

      if (!drag.active) {
        const distance = Math.hypot(
          event.clientX - drag.startX,
          event.clientY - drag.startY,
        );
        if (distance < DRAG_THRESHOLD_PX) return;
        setDrag({ ...drag, active: true });
      }

      const isX = axis === 'x';
      const pointer = isX ? event.clientX : event.clientY;

      const elements = getElements();
      const from = columns.findIndex((column) => column.key === drag.key);
      autoScrollElement(elements[from], axis, event);

      for (const [to, column] of columns.entries()) {
        const rect = elements[to]?.getBoundingClientRect();
        if (!rect) continue;

        const start = isX ? rect.left : rect.top;
        const size = isX ? rect.width : rect.height;
        if (pointer < start || pointer >= start + size) continue;

        // Wait for the midpoint, or unequal sizes would swap back and forth.
        const middle = start + size / 2;
        const passed = to > from ? pointer > middle : pointer < middle;
        if (to !== from && passed) onMove(drag.key, column.key);
        return;
      }
    };

    const handleEnd = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      if (drag.active) suppressNextClick();
      setDrag(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };
  }, [drag, axis, columns, getElements, onMove]);

  const startDrag = useCallback(
    (event: PointerEvent, column: ShelterColumn | undefined) => {
      if (event.button !== 0 || !column || column.frozen) return;
      setDrag({
        key: column.key,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        active: false,
      });
    },
    [],
  );

  return { draggingKey: drag?.active ? drag.key : null, startDrag };
}
