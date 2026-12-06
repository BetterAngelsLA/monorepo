import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';
import { Tab } from './Tab';

const renderTab = async (selected: boolean, onLayout = vi.fn()) => {
  const view = await render(
    <Tab value="x" label="X" selected={selected} onPress={vi.fn()} onLayout={onLayout} />,
  );

  return { view, onLayout };
};

describe('Tab', () => {
  it('shows the underline only when selected', async () => {
    const selected = await renderTab(true);
    expect(selected.view.getByTestId('tab-underline')).toBeTruthy();

    const unselected = await renderTab(false);
    expect(unselected.view.queryByTestId('tab-underline')).toBeNull();
  });

  it('forwards the layout event the bar measures the tab with', async () => {
    const { view, onLayout } = await renderTab(false);

    fireEvent(view.getByTestId('tab-x'), 'layout', {
      nativeEvent: { layout: { x: 1, y: 2, width: 3, height: 4 } },
    });

    expect(onLayout).toHaveBeenCalledTimes(1);
  });
});
