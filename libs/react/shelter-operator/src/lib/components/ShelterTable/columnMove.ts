import { move } from '@dnd-kit/helpers';
import type { DragEndEvent } from '@dnd-kit/react';
import type { ShelterColumnKey } from './shelterColumns';

export type ColumnMove = {
  from: ShelterColumnKey;
  to: ShelterColumnKey;
};

/**
 * Turn a dnd-kit drag end into a key-to-key move against the original order.
 * `move` accounts for dnd-kit's projected sortable index, which is the only
 * reliable destination when the drop lands on the dragged item itself.
 */
export function getColumnMove(
  keys: readonly ShelterColumnKey[],
  event: DragEndEvent,
): ColumnMove | null {
  if (event.canceled || !event.operation.source) return null;

  const from = String(event.operation.source.id) as ShelterColumnKey;
  const fromIndex = keys.indexOf(from);
  if (fromIndex < 0) return null;

  const moved = move([...keys], event);
  const toIndex = moved.indexOf(from);
  if (toIndex < 0 || toIndex === fromIndex) return null;

  return { from, to: keys[toIndex] };
}
