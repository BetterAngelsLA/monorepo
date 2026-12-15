import { render } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';
import { TaskList } from './TaskList';

const mocks = vi.hoisted(() => ({
  items: [{ id: '1' }] as { id: string }[],
}));

vi.mock('@monorepo/apollo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@monorepo/apollo')>();

  return {
    ...actual,
    useInfiniteScrollQuery: () => ({
      items: mocks.items,
      total: mocks.items.length,
      loading: false,
      loadMore: vi.fn(),
      reload: vi.fn(),
      reloading: false,
      hasMore: false,
      error: null,
      queryKey: 'tasks',
    }),
  };
});

vi.mock('../InfiniteList/FocusedInfiniteList', () => ({
  FocusedInfiniteList: () => null,
}));

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TextRegular: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

describe('TaskList items callback', () => {
  it('reports the current items and again when they change', async () => {
    const onItemsChange = vi.fn();
    const view = await render(
      <TaskList renderItem={() => null} onItemsChange={onItemsChange} />,
    );

    expect(onItemsChange).toHaveBeenLastCalledWith(mocks.items);

    mocks.items = [{ id: '1' }, { id: '2' }];
    await view.rerender(
      <TaskList renderItem={() => null} onItemsChange={onItemsChange} />,
    );

    expect(onItemsChange).toHaveBeenLastCalledWith(mocks.items);
    expect(onItemsChange).toHaveBeenCalledTimes(2);
  });
});
