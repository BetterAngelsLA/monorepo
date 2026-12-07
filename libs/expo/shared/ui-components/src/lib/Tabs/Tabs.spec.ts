import { selectedTabScrollX } from './Tabs';

const viewport = 400;
const padding = 16;

describe('selectedTabScrollX', () => {
  it('does not move the row when the selected tab is fully visible', () => {
    expect(
      selectedTabScrollX({
        position: { x: 100, width: 80 },
        scrollX: 0,
        viewportWidth: viewport,
        padding,
      }),
    ).toBeNull();
  });

  it('scrolls right for a tab past the viewport edge', () => {
    expect(
      selectedTabScrollX({
        position: { x: 380, width: 80 },
        scrollX: 0,
        viewportWidth: viewport,
        padding,
      }),
    ).toBe(76);
  });

  it('scrolls left for a tab before the visible window', () => {
    expect(
      selectedTabScrollX({
        position: { x: 20, width: 80 },
        scrollX: 200,
        viewportWidth: viewport,
        padding,
      }),
    ).toBe(4);
  });

  it('does nothing before the bar or a tab has been measured', () => {
    expect(
      selectedTabScrollX({
        position: undefined,
        scrollX: 0,
        viewportWidth: viewport,
        padding,
      }),
    ).toBeNull();

    expect(
      selectedTabScrollX({
        position: { x: 380, width: 80 },
        scrollX: 0,
        viewportWidth: 0,
        padding,
      }),
    ).toBeNull();
  });
});
