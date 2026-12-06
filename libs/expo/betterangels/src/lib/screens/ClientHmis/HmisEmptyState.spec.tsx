import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { HmisEmptyState } from './HmisEmptyState';
import {
  getHmisEmptyInteractionsCopy,
  hmisEmptyDocumentsCopy,
  hmisEmptyLocationsCopy,
} from './hmisEmptyCopy';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  const TextMock = ({ children }: { children: React.ReactNode }) =>
    React.createElement(Text, null, children);

  return { TextBold: TextMock, TextRegular: TextMock };
});

describe('HmisEmptyState', () => {
  it('renders the icon, title and explanation', async () => {
    const { getByText, getByTestId } = await render(
      <HmisEmptyState
        icon={<Text testID="empty-icon">icon</Text>}
        title="No documents yet"
        body="After you upload a document, it will appear here."
      />,
    );

    expect(getByTestId('empty-icon')).toBeTruthy();
    expect(getByText('No documents yet')).toBeTruthy();
    expect(
      getByText('After you upload a document, it will appear here.'),
    ).toBeTruthy();
  });

  it.each([
    ['documents', hmisEmptyDocumentsCopy],
    ['locations', hmisEmptyLocationsCopy],
    ['linked interactions', getHmisEmptyInteractionsCopy(true)],
    ['unlinked interactions', getHmisEmptyInteractionsCopy(false)],
  ])('renders the real %s copy', async (_name, copy) => {
    const view = await render(
      <HmisEmptyState icon={<Text>icon</Text>} {...copy} />,
    );

    expect(view.getByText(copy.title)).toBeTruthy();
    expect(view.getByText(copy.body)).toBeTruthy();
  });
});
