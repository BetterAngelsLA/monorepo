import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { HmisEmptyState } from './HmisEmptyState';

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
});
