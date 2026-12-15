import { render, userEvent } from '@testing-library/react-native';
import { TextInput } from 'react-native';
import { FieldCardHmisNote } from './FieldCardHmisNote';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Pressable, Text, View } = await import('react-native');

  return {
    FieldCard: ({
      title,
      summary,
      children,
      onToggle,
    }: {
      title: string;
      summary?: React.ReactNode;
      children?: React.ReactNode;
      onToggle?: () => void;
    }) =>
      React.createElement(
        View,
        null,
        React.createElement(
          Pressable,
          { onPress: onToggle },
          React.createElement(Text, null, title),
        ),
        summary
          ? React.createElement(
              Pressable,
              { onPress: onToggle, accessible: false },
              summary,
            )
          : null,
        children,
      ),
    TextRegular: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

const input = (
  <TextInput
    accessibilityLabel="Title"
    accessibilityHint="Enters a title"
    testID="title-input"
  />
);

describe('FieldCardHmisNote', () => {
  it('toggles from the header', async () => {
    const onPress = vi.fn();
    const view = await render(
      <FieldCardHmisNote
        title="Title"
        actionName="Add Title"
        expanded
        onPress={onPress}
      >
        {input}
      </FieldCardHmisNote>,
    );

    await userEvent.press(view.getByText('Title'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not toggle when expanded content is pressed', async () => {
    const onPress = vi.fn();
    const view = await render(
      <FieldCardHmisNote
        title="Title"
        actionName="Add Title"
        expanded
        onPress={onPress}
      >
        {input}
      </FieldCardHmisNote>,
    );

    await userEvent.press(view.getByTestId('title-input'));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('toggles from the collapsed value', async () => {
    const onPress = vi.fn();
    const view = await render(
      <FieldCardHmisNote
        title="Title"
        actionName="Add Title"
        value="Existing title"
        onPress={onPress}
      />,
    );

    await userEvent.press(view.getByText('Existing title'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
