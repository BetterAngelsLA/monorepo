import { getReplayUnmaskProps } from '@monorepo/expo/shared/static';
import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import { ReplayUnmask } from './ReplayUnmask';

/**
 * The native SDKs read the unmask marker off a view's accessibility label.
 * Losing the prop turns a visible title back into a masked one with no other
 * test failing, so it is asserted here rather than left to a device run.
 */
describe('ReplayUnmask', () => {
  it('marks the subtree as recordable', async () => {
    await render(
      <ReplayUnmask testID="unmask">
        <Text>Settings</Text>
      </ReplayUnmask>,
    );

    expect(screen.getByTestId('unmask').props.accessibilityLabel).toBe(
      'ph-no-mask',
    );
    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('keeps the marker out of the accessibility tree', async () => {
    await render(
      <ReplayUnmask testID="unmask">
        <Text>Settings</Text>
      </ReplayUnmask>,
    );

    const wrapper = screen.getByTestId('unmask');
    // TalkBack would otherwise announce "ph-no-mask" instead of the title.
    expect(wrapper.props.importantForAccessibility).toBe('no');
    expect(wrapper.props.accessible).toBe(false);
    // React Native may flatten a layout-only View, which drops the native view
    // the marker is read from.
    expect(wrapper.props.collapsable).toBe(false);
  });

  it('keeps the layout props the caller passes', async () => {
    await render(
      <ReplayUnmask testID="unmask" style={{ marginTop: 8 }}>
        <Text>Settings</Text>
      </ReplayUnmask>,
    );

    expect(screen.getByTestId('unmask').props.style).toEqual({ marginTop: 8 });
  });

  it('recomputes the marker when the platform changes', () => {
    const original = Platform.OS;

    try {
      Object.defineProperty(Platform, 'OS', {
        value: 'web',
        configurable: true,
      });
      expect(getReplayUnmaskProps()).toEqual({});

      Object.defineProperty(Platform, 'OS', {
        value: 'ios',
        configurable: true,
      });
      expect(getReplayUnmaskProps()).toMatchObject({
        accessibilityLabel: 'ph-no-mask',
      });
    } finally {
      Object.defineProperty(Platform, 'OS', {
        value: original,
        configurable: true,
      });
    }
  });

  it('adds no marker on web, where nothing is recorded', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', {
      value: 'web',
      configurable: true,
    });

    try {
      await render(
        <ReplayUnmask testID="unmask">
          <Text>Settings</Text>
        </ReplayUnmask>,
      );

      // `accessibilityLabel` is a DOM `aria-label` there, which would replace
      // the title as the wrapper's accessible name.
      const wrapper = screen.getByTestId('unmask');
      expect(wrapper.props.accessibilityLabel).toBeUndefined();
      expect(screen.getByText('Settings')).toBeTruthy();
    } finally {
      Object.defineProperty(Platform, 'OS', {
        value: original,
        configurable: true,
      });
    }
  });
});
