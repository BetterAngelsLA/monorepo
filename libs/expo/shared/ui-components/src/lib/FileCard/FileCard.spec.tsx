import { fireEvent, render } from '@testing-library/react-native';
import { FileCard } from './FileCard';

vi.mock('expo-image', () => ({
  Image: () => null,
}));

vi.mock('../ReplayMask', () => ({
  ReplayMask: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../ReplayMask', () => ({
  ReplayMask: ({ children }: { children: React.ReactNode }) => children,
}));

const FORMATTED_DATE = '08/01/2026';

describe('FileCard', () => {
  it('renders a completed document row with its formatted date', async () => {
    const { getByText, queryByText } = await render(
      <FileCard
        filename="consent.pdf"
        url="https://example.com/doc.pdf"
        createdAt="2026-08-01T12:00:00.000Z"
        onPress={() => undefined}
      />,
    );

    expect(getByText('consent.pdf')).toBeTruthy();
    expect(getByText(FORMATTED_DATE)).toBeTruthy();
    expect(queryByText('Cancel')).toBeNull();
    expect(queryByText('Retry')).toBeNull();
  });

  it('opens on press for a completed document', async () => {
    const onPress = vi.fn();
    const { getByText } = await render(
      <FileCard
        filename="a.pdf"
        url="u"
        createdAt="2026-08-01T12:00:00.000Z"
        onPress={onPress}
      />,
    );

    await fireEvent.press(getByText('a.pdf'));
    expect(onPress).toHaveBeenCalled();
  });

  it('exposes a delete action when one is provided', async () => {
    const onDelete = vi.fn();
    const { getByLabelText } = await render(
      <FileCard
        filename="a.pdf"
        url="u"
        createdAt="2026-08-01T12:00:00.000Z"
        onPress={() => undefined}
        onDelete={onDelete}
      />,
    );

    await fireEvent.press(getByLabelText('delete document'));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('has no delete action by default', async () => {
    const { queryByLabelText } = await render(
      <FileCard
        filename="a.pdf"
        url="u"
        createdAt="2026-08-01T12:00:00.000Z"
        onPress={() => undefined}
      />,
    );

    expect(queryByLabelText('delete document')).toBeNull();
  });

  it('exposes a disabled state when disabled', async () => {
    const { getByLabelText } = await render(
      <FileCard
        filename="a.pdf"
        url="u"
        createdAt="2026-08-01T12:00:00.000Z"
        onPress={() => undefined}
        disabled
      />,
    );

    expect(
      getByLabelText('open document modal').props.accessibilityState,
    ).toEqual({ disabled: true });
  });
});
