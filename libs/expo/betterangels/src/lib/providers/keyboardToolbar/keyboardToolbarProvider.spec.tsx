import { render } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import KeyboardToolbarProvider from './keyboardToolbarProvider';
import { useKeyboardToolbarContent } from './keyboardToolbarContext';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text: RNText, View: RNView } = await import('react-native');
  const Content = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(RNView, null, children);
  const Done = () => React.createElement(RNText, null, 'Done');
  const KeyboardToolbar = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(RNView, null, children);

  return {
    KeyboardEvents: {
      addListener: () => ({ remove: vi.fn() }),
    },
    KeyboardToolbar: Object.assign(KeyboardToolbar, { Content, Done }),
  };
});

function Consumer({
  owner,
  content,
}: {
  owner: object;
  content: React.ReactNode;
}) {
  const setContent = useKeyboardToolbarContent();

  useEffect(() => {
    setContent(content, owner);

    return () => setContent(null, owner);
  }, [content, owner, setContent]);

  return null;
}

describe('KeyboardToolbarProvider', () => {
  it('does not let an unmounting consumer clear another owner content', async () => {
    const ownerA = {};
    const ownerB = {};
    const view = await render(
      <KeyboardToolbarProvider>
        <Consumer owner={ownerA} content={<Text>A</Text>} />
        <Consumer owner={ownerB} content={<Text>B</Text>} />
      </KeyboardToolbarProvider>,
    );

    expect(view.getByText('B')).toBeTruthy();

    await view.rerender(
      <KeyboardToolbarProvider>
        <Consumer owner={ownerB} content={<Text>B</Text>} />
      </KeyboardToolbarProvider>,
    );

    expect(view.getByText('B')).toBeTruthy();
    expect(view.queryByText('A')).toBeNull();

    await view.rerender(
      <KeyboardToolbarProvider>
        <Consumer owner={ownerA} content={<Text>A</Text>} />
      </KeyboardToolbarProvider>,
    );

    expect(view.getByText('A')).toBeTruthy();
    expect(view.queryByText('B')).toBeNull();
  });
});
