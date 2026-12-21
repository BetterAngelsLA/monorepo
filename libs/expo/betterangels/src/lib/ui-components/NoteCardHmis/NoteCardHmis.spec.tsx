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

vi.mock('../NoteCard/NoteCardByline', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({
      createdBy,
      organization,
    }: {
      createdBy?: { firstName?: string; lastName?: string } | null;
      organization?: { name?: string } | null;
    }) =>
      React.createElement(
        Text,
        { testID: 'byline' },
        `${createdBy?.firstName ?? ''} ${createdBy?.lastName ?? ''}|${
          organization?.name ?? ''
        }`,
      ),
  };
});

vi.mock('../NoteCard/NoteCardServices', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({
      note,
    }: {
      note: {
        providedServices: { service?: { label?: string } | null }[];
        requestedServices: { service?: { label?: string } | null }[];
      };
    }) =>
      React.createElement(
        Text,
        { testID: 'services' },
        [
          ...note.requestedServices.map((item) => item.service?.label ?? ''),
          ...note.providedServices.map((item) => item.service?.label ?? ''),
        ].join(','),
      ),
  };
});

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

  it('renders the Clarity byline and service rows', async () => {
    const view = await render(
      <NoteCardHmis
        hmisNote={{
          id: '1',
          createdBy: { firstName: 'Paul', lastName: 'Vecchio' },
          organization: { name: 'System' },
          requestedServices: [{ service: { label: 'ddd' } }],
          providedServices: [{ service: { label: 'est' } }],
        }}
      />,
    );

    expect(view.getByTestId('byline').props.children).toBe(
      'Paul Vecchio|System',
    );
    expect(view.getByTestId('services').props.children).toBe('ddd,est');
  });

  it('renders requested services when none are provided', async () => {
    const view = await render(
      <NoteCardHmis
        hmisNote={{
          id: '1',
          requestedServices: [{ service: { label: 'ddd' } }],
        }}
      />,
    );

    expect(view.getByTestId('services').props.children).toBe('ddd');
  });

  it('omits the footer without a date', async () => {
    const view = await render(<NoteCardHmis hmisNote={{ id: '1' }} />);

    expect(view.queryByTestId('note-footer')).toBeNull();
  });
});
