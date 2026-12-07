import { fireEvent, render } from '@testing-library/react-native';
import { PendingAttachBannerHmis } from './PendingAttachBannerHmis';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Pressable, Text: RNText } = await import('react-native');

  const TextMock = ({ children }: { children: React.ReactNode }) =>
    React.createElement(RNText, null, children);

  return {
    TextBold: TextMock,
    TextRegular: TextMock,
    TextButton: ({
      title,
      onPress,
    }: {
      title: string;
      onPress: () => void;
    }) =>
      React.createElement(
        Pressable,
        { accessibilityLabel: title, onPress },
        React.createElement(RNText, null, title),
      ),
    Button: ({
      title,
      onPress,
    }: {
      title: string;
      onPress: () => void;
    }) =>
      React.createElement(
        Pressable,
        { accessibilityLabel: title, onPress },
        React.createElement(RNText, null, title),
      ),
  };
});

const steps = [
  { key: 'location', location: { latitude: 1, longitude: 2, formattedAddress: 'x' } },
  { key: 'tasks', tasks: [] },
] as never;

describe('PendingAttachBannerHmis', () => {
  it('lists the missing pieces and retries', async () => {
    const onRetry = vi.fn();
    const view = await render(
      <PendingAttachBannerHmis
        steps={steps}
        retrying={false}
        onRetry={onRetry}
        onEdit={vi.fn()}
      />,
    );

    expect(
      view.getByText('The note is in Clarity, but its location and follow-up tasks did not attach.'),
    ).toBeTruthy();
    fireEvent.press(view.getByLabelText('Retry'));

    expect(onRetry).toHaveBeenCalled();
  });

  it('opens the note form instead', async () => {
    const onEdit = vi.fn();
    const view = await render(
      <PendingAttachBannerHmis
        steps={steps}
        retrying={false}
        onRetry={vi.fn()}
        onEdit={onEdit}
      />,
    );

    fireEvent.press(view.getByLabelText('Open note'));

    expect(onEdit).toHaveBeenCalled();
  });

  it('renders nothing without missing steps', async () => {
    const view = await render(
      <PendingAttachBannerHmis
        steps={[]}
        retrying={false}
        onRetry={vi.fn()}
        onEdit={vi.fn()}
      />,
    );

    expect(view.toJSON()).toBeNull();
  });
});
