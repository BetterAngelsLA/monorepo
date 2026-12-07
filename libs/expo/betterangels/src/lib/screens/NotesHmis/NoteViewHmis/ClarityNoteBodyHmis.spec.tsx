import { render } from '@testing-library/react-native';
import type { StyleProp, TextStyle } from 'react-native';
import { ClarityNoteBodyHmis } from './ClarityNoteBodyHmis';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TextRegular: ({
      children,
      style,
    }: {
      children: React.ReactNode;
      style?: StyleProp<TextStyle>;
    }) => React.createElement(Text, { style }, children),
  };
});

describe('ClarityNoteBodyHmis', () => {
  it('renders bold, italic and lists from Clarity HTML', async () => {
    const view = await render(
      <ClarityNoteBodyHmis html="<p><strong>Bold</strong> and <em>italic</em></p><ul><li>one</li><li>two</li></ul>" />,
    );

    expect(view.getByText('Bold')).toHaveStyle({ fontWeight: '700' });
    expect(view.getByText('and ')).toBeTruthy();
    expect(view.getByText('italic')).toHaveStyle({ fontStyle: 'italic' });
    expect(view.getByText('one')).toBeTruthy();
    expect(view.getByText('two')).toBeTruthy();
    expect(view.getAllByText('•', { exact: true })).toHaveLength(2);
  });

  it('renders nothing for empty HTML', async () => {
    const view = await render(<ClarityNoteBodyHmis html="" />);

    expect(view.toJSON()).toBeNull();
  });
});
