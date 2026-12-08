import { render } from '@testing-library/react-native';
import { forwardRef, useImperativeHandle } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GirpNoteForm } from './GirpNoteForm';

const mocks = vi.hoisted(() => ({
  setKeyboardToolbarContent: vi.fn(),
  editor: {
    setValue: vi.fn(),
    getHTML: vi.fn(async () => '<p>Body</p>'),
    toggleBold: vi.fn(),
    toggleItalic: vi.fn(),
    toggleUnderline: vi.fn(),
    toggleUnorderedList: vi.fn(),
    toggleOrderedList: vi.fn(),
    toggleCheckboxList: vi.fn(),
    toggleBlockQuote: vi.fn(),
  },
}));

vi.mock('../../providers', () => ({
  useKeyboardToolbarContent: () => mocks.setKeyboardToolbarContent,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Button: ({ title, onPress }: { title: string; onPress?: () => void }) => (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text>{title}</Text>
    </Pressable>
  ),
  KeyboardAwareScrollView: ({ children }: { children: React.ReactNode }) => (
    <View>{children}</View>
  ),
  TextBold: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
  TextRegular: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('react-native-enriched-html', () => ({
  EnrichedTextInput: forwardRef(
    (
      _props: Record<string, unknown>,
      ref: React.ForwardedRef<typeof mocks.editor>,
    ) => {
      useImperativeHandle(ref, () => mocks.editor);

      return <View testID="editor" />;
    },
  ),
}));

describe('GirpNoteForm', () => {
  beforeEach(() => {
    mocks.setKeyboardToolbarContent.mockClear();
  });

  it('registers the format controls in the keyboard toolbar and clears them on unmount', async () => {
    const view = await render(<GirpNoteForm onDone={vi.fn()} />);

    expect(mocks.setKeyboardToolbarContent).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
    );

    const owner = mocks.setKeyboardToolbarContent.mock.calls[0]?.[1];

    await view.unmount();

    expect(mocks.setKeyboardToolbarContent).toHaveBeenCalledWith(null, owner);
  });
});
