import { DragDropProvider } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import type { ReactNode } from 'react';
import { getColumnMove } from './columnMove';
import type { ShelterColumnKey } from './shelterColumns';

type ColumnDragProviderProps = {
  keys: readonly ShelterColumnKey[];
  onMove: (key: ShelterColumnKey, targetKey: ShelterColumnKey) => void;
  children: ReactNode;
};

/**
 * Shared dnd-kit setup for the table headers and the columns menu. The default
 * sensors, auto-scroller, accessibility announcements, feedback, and optimistic
 * sorting are intentionally left enabled.
 */
export function ColumnDragProvider({
  keys,
  onMove,
  children,
}: ColumnDragProviderProps) {
  return (
    <DragDropProvider
      onDragEnd={(event) => {
        if (event.canceled) return;

        const { source } = event.operation;
        if (!isSortable(source)) return;

        const move = getColumnMove(keys, source);
        if (move) onMove(move.from, move.to);
      }}
    >
      {children}
    </DragDropProvider>
  );
}
