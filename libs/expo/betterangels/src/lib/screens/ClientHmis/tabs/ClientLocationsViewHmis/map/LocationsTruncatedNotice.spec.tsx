import { render } from '@testing-library/react-native';
import { LocationsTruncatedNotice } from './LocationsTruncatedNotice';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TextRegular: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

describe('LocationsTruncatedNotice', () => {
  it('says that older pins are missing', async () => {
    const { getByText } = await render(<LocationsTruncatedNotice />);

    getByText(
      "Showing this client's most recent locations. Older pins may be missing.",
    );
  });
});
