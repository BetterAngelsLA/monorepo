import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ClarityNoteBodyHmis } from './ClarityNoteBodyHmis';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TextRegular: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

vi.mock('react-native-enriched-html', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    EnrichedText: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, { testID: 'enriched-body' }, children),
  };
});

describe('ClarityNoteBodyHmis', () => {
  it('hands only the permitted HTML subset to the renderer', async () => {
    const view = await render(
      <ClarityNoteBodyHmis html='<p onclick="bad()"><b>Bold</b> and <i>italic</i><script>alert(1)</script></p>' />,
    );

    expect(view.getByTestId('enriched-body').props.children).toBe(
      '<p><strong>Bold</strong> and <em>italic</em></p>',
    );
  });

  it('renders nothing for empty HTML', async () => {
    const view = await render(<ClarityNoteBodyHmis html="" />);

    expect(view.toJSON()).toBeNull();
  });
});
