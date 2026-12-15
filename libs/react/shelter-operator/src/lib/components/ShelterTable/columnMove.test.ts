import type { DragEndEvent } from '@dnd-kit/react';
import { describe, expect, it } from 'vitest';
import { getColumnMove } from './columnMove';

function dragEnd({
  sourceId,
  sourceIndex,
  targetId = sourceId,
}: {
  sourceId: string;
  sourceIndex: number;
  targetId?: string;
}) {
  return {
    canceled: false,
    operation: {
      source: { id: sourceId, index: sourceIndex },
      target: { id: targetId === sourceId ? sourceId : targetId },
    },
  } as unknown as DragEndEvent;
}

const keys = ['id', 'status', 'address'] as const;

describe('getColumnMove', () => {
  it('maps a downward drag to the projected destination key', () => {
    expect(
      getColumnMove([...keys], dragEnd({ sourceId: 'id', sourceIndex: 1 })),
    ).toEqual({ from: 'id', to: 'status' });
  });

  it('maps an upward drag to the projected destination key', () => {
    expect(
      getColumnMove(
        [...keys],
        dragEnd({ sourceId: 'address', sourceIndex: 0 }),
      ),
    ).toEqual({ from: 'address', to: 'id' });
  });

  it('returns null when the item did not move', () => {
    expect(
      getColumnMove([...keys], dragEnd({ sourceId: 'id', sourceIndex: 0 })),
    ).toBeNull();
  });

  it('returns null for an unknown dragged key', () => {
    expect(
      getColumnMove(
        [...keys],
        dragEnd({ sourceId: 'missing', sourceIndex: 0 }),
      ),
    ).toBeNull();
  });
});
