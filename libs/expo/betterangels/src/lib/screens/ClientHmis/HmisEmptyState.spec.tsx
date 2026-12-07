import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { HmisEmptyState } from './HmisEmptyState';
import {
  getHmisEmptyInteractionsCopy,
  hmisEmptyDocumentsCopy,
  hmisEmptyHistoryCopy,
  hmisEmptyLocationsCopy,
  hmisEmptyProgramsCopy,
} from './hmisEmptyCopy';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  const TextMock = ({ children }: { children: React.ReactNode }) =>
    React.createElement(Text, null, children);

  return { TextBold: TextMock, TextRegular: TextMock };
});

describe('HmisEmptyState', () => {
  it('renders the title and explanation, with the icon hidden', async () => {
    const { getByText, queryByTestId } = await render(
      <HmisEmptyState
        icon={<Text testID="empty-icon">icon</Text>}
        title="No documents yet"
        body="After you upload a document, it will appear here."
      />,
    );

    expect(queryByTestId('empty-icon')).toBeNull();
    expect(getByText('No documents yet')).toBeTruthy();
    expect(
      getByText('After you upload a document, it will appear here.'),
    ).toBeTruthy();
  });

  it.each([
    [
      'documents',
      hmisEmptyDocumentsCopy,
      'No documents yet',
      'After you upload a document, it will appear here along with its folder.',
    ],
    [
      'locations',
      hmisEmptyLocationsCopy,
      'No locations yet',
      'Locations you add to an interaction will appear here.',
    ],
    [
      'linked interactions',
      getHmisEmptyInteractionsCopy(true),
      'No notes yet',
      'Add a note and it will appear here.',
    ],
    [
      'history',
      hmisEmptyHistoryCopy,
      'No history yet',
      'Changes and services recorded in Clarity will appear here.',
    ],
    [
      'programs',
      hmisEmptyProgramsCopy,
      'No programs yet',
      'Program enrollments from Clarity will appear here.',
    ],
    [
      'unlinked interactions',
      getHmisEmptyInteractionsCopy(false),
      'Clarity link missing',
      'This client is not linked to Clarity, so its notes cannot be shown.',
    ],
  ])('renders the real %s copy', async (_name, copy, title, body) => {
    const view = await render(
      <HmisEmptyState icon={<Text>icon</Text>} {...copy} />,
    );

    expect(view.getByText(title)).toBeTruthy();
    expect(view.getByText(body)).toBeTruthy();
  });
});
