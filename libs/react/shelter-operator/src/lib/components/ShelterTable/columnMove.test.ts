import { describe, expect, it } from 'vitest';
import { getColumnMove } from './columnMove';

const keys = ['id', 'status', 'address'] as const;

describe('getColumnMove', () => {
  it('maps a downward drag to the destination key', () => {
    expect(getColumnMove([...keys], { initialIndex: 0, index: 1 })).toEqual({
      from: 'id',
      to: 'status',
    });
  });

  it('maps an upward drag to the destination key', () => {
    expect(getColumnMove([...keys], { initialIndex: 2, index: 0 })).toEqual({
      from: 'address',
      to: 'id',
    });
  });

  it('returns null when the item did not move', () => {
    expect(getColumnMove([...keys], { initialIndex: 1, index: 1 })).toBeNull();
  });

  it('returns null when either position is outside the sortable keys', () => {
    expect(getColumnMove([...keys], { initialIndex: 0, index: 5 })).toBeNull();
    expect(getColumnMove([...keys], { initialIndex: -1, index: 0 })).toBeNull();
  });
});
