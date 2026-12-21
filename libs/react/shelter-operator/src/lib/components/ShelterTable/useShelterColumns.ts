import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SHELTER_COLUMNS,
  type ShelterColumn,
  type ShelterColumnKey,
} from './shelterColumns';

const STORAGE_KEY_PREFIX = 'shelter-operator:shelter-columns';

type Layout = {
  /** Column keys in the user's order; empty means the default order. */
  order: string[];
  hidden: string[];
};

const DEFAULT_LAYOUT: Layout = {
  order: [],
  hidden: SHELTER_COLUMNS.filter((column) => column.hiddenByDefault).map(
    (column) => column.key,
  ),
};

function storageKey(userId: string) {
  return `${STORAGE_KEY_PREFIX}:${userId}`;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

function isLayout(value: unknown): value is Layout {
  return (
    typeof value === 'object' &&
    value !== null &&
    'order' in value &&
    isStringArray(value.order) &&
    'hidden' in value &&
    isStringArray(value.hidden)
  );
}

function readLayout(userId: string | undefined): Layout {
  if (!userId) return DEFAULT_LAYOUT;

  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(storageKey(userId)) ?? 'null',
    );
    return isLayout(saved) ? saved : DEFAULT_LAYOUT;
  } catch {
    // Unreadable or blocked storage: fall back to the defaults.
    return DEFAULT_LAYOUT;
  }
}

function writeLayout(userId: string | undefined, layout: Layout) {
  if (!userId) return;

  try {
    if (layout === DEFAULT_LAYOUT) {
      localStorage.removeItem(storageKey(userId));
      return;
    }
    localStorage.setItem(storageKey(userId), JSON.stringify(layout));
  } catch (err) {
    console.error('save_shelter_columns_failed', {
      name: err instanceof Error ? err.name : 'unknown',
    });
  }
}

/**
 * Apply a saved order. Frozen columns always lead, and a column the saved
 * order does not know about yet goes after its neighbor in the default order.
 */
function orderColumns(order: string[]): ShelterColumn[] {
  const ordered = [...new Set(order)].flatMap(
    (key) => SHELTER_COLUMNS.find((column) => column.key === key) ?? [],
  );

  SHELTER_COLUMNS.forEach((column, index) => {
    if (ordered.includes(column)) return;
    const previous = SHELTER_COLUMNS[index - 1];
    ordered.splice(ordered.indexOf(previous) + 1, 0, column);
  });

  return [
    ...ordered.filter((column) => column.frozen),
    ...ordered.filter((column) => !column.frozen),
  ];
}

/**
 * Order and visibility of the shelter table columns, remembered per user in
 * this browser. Nothing is read or saved until the user is known.
 */
export function useShelterColumns(userId: string | undefined) {
  const [state, setState] = useState(() => ({
    userId,
    layout: readLayout(userId),
  }));

  let layout = state.layout;
  if (state.userId !== userId) {
    layout = readLayout(userId);
    setState({ userId, layout });
  }

  useEffect(() => {
    if (!userId) return;

    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== storageKey(userId)) return;
      setState({ userId, layout: readLayout(userId) });
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [userId]);

  const update = useCallback(
    (next: Layout) => {
      writeLayout(userId, next);
      setState({ userId, layout: next });
    },
    [userId],
  );

  const columns = useMemo(() => orderColumns(layout.order), [layout.order]);

  const visibleColumns = useMemo(
    () =>
      columns.filter(
        (column) => column.frozen || !layout.hidden.includes(column.key),
      ),
    [columns, layout.hidden],
  );

  const toggleColumn = useCallback(
    (key: ShelterColumnKey) => {
      const hidden = layout.hidden.includes(key)
        ? layout.hidden.filter((hiddenKey) => hiddenKey !== key)
        : [...layout.hidden, key];
      update({ ...layout, hidden });
    },
    [layout, update],
  );

  /** Move a column to another column's position. */
  const moveColumn = useCallback(
    (key: ShelterColumnKey, targetKey: ShelterColumnKey) => {
      const order = columns.map((column) => column.key);
      const from = order.indexOf(key);
      const to = order.indexOf(targetKey);
      if (from < 0 || to < 0 || from === to) return;
      if (columns[from].frozen || columns[to].frozen) return;

      order.splice(from, 1);
      order.splice(to, 0, key);
      update({ ...layout, order });
    },
    [columns, layout, update],
  );

  const resetColumns = useCallback(() => update(DEFAULT_LAYOUT), [update]);

  return { columns, visibleColumns, toggleColumn, moveColumn, resetColumns };
}
