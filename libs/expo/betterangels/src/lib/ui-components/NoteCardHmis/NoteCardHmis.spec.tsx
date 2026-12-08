import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import NoteCardHmis from './index';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TextRegular: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

vi.mock('../NoteCard/NoteCardFooter', () => ({
  default: ({
    interactedAt,
    isSubmitted,
  }: {
    interactedAt: string;
    isSubmitted: boolean;
  }) => (
    <Text testID="note-footer">
      {interactedAt}|{String(isSubmitted)}
    </Text>
  ),
}));

vi.mock('../NoteCard/NoteCardHeader', () => ({
  default: () => null,
}));

vi.mock('../NoteCard/NoteCardByline', () => ({
  default: () => null,
}));

vi.mock('../NoteCard/NoteCardServices', () => ({
  default: () => null,
}));

describe('NoteCardHmis', () => {
  it('lets the footer format the raw date and does not mark it as a draft', async () => {
    const view = await render(
      <NoteCardHmis hmisNote={{ id: '1', date: '2026-12-08' }} />,
    );

    expect(view.getByTestId('note-footer').props.children).toEqual([
      '2026-12-08',
      '|',
      'true',
    ]);
  });

  it('shows an attached location', async () => {
    const view = await render(
      <NoteCardHmis
        hmisNote={{
          id: '1',
          location: { address: { formattedAddress: '123 Main St' } },
        }}
      />,
    );

    expect(view.getByText('Location: 123 Main St')).toBeTruthy();
  });

  it('omits the footer without a date', async () => {
    const view = await render(<NoteCardHmis hmisNote={{ id: '1' }} />);

    expect(view.queryByTestId('note-footer')).toBeNull();
  });
});
