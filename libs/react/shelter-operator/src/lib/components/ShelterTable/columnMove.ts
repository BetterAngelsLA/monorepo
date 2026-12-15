import type { ShelterColumnKey } from './shelterColumns';

export type ColumnMove = {
  from: ShelterColumnKey;
  to: ShelterColumnKey;
};

type SortablePosition = {
  index: number;
  initialIndex: number;
};

/**
 * Map dnd-kit's sortable positions back onto our column keys. The sortable
 * list excludes the frozen column, so these indexes align with `keys`.
 */
export function getColumnMove(
  keys: readonly ShelterColumnKey[],
  source: SortablePosition,
): ColumnMove | null {
  const { initialIndex, index } = source;
  if (initialIndex === index) return null;

  const from = keys[initialIndex];
  const to = keys[index];
  if (from == null || to == null) return null;

  return { from, to };
}
