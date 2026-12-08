import { fireEvent, render } from '@testing-library/react-native';
import type {
  EnrichedTextInputInstance,
  OnChangeStateEvent,
} from 'react-native-enriched-html';
import type { RefObject } from 'react';
import { GirpNoteFormatToolbar } from './GirpNoteFormatToolbar';

vi.mock('react-native-svg', async () => {
  const React = await import('react');
  const { Text, View } = await import('react-native');
  const stub = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(View, null, children);
  const textStub = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(Text, null, children);

  return {
    default: stub,
    Circle: stub,
    Path: stub,
    Rect: stub,
    Text: textStub,
  };
});

function state(active: readonly string[]) {
  const keys = [
    'bold',
    'italic',
    'underline',
    'unorderedList',
    'orderedList',
    'checkboxList',
    'blockQuote',
  ] as const;

  return Object.fromEntries(
    keys.map((key) => [
      key,
      {
        isActive: active.includes(key),
        isBlocking: false,
        isConflicting: false,
      },
    ]),
  ) as unknown as OnChangeStateEvent;
}

function editor() {
  return {
    current: {
      toggleBold: vi.fn(),
      toggleItalic: vi.fn(),
      toggleUnderline: vi.fn(),
      toggleUnorderedList: vi.fn(),
      toggleOrderedList: vi.fn(),
      toggleCheckboxList: vi.fn(),
      toggleBlockQuote: vi.fn(),
    },
  } as unknown as RefObject<EnrichedTextInputInstance | null>;
}

describe('GirpNoteFormatToolbar', () => {
  it('wires each control to the editor command', async () => {
    const editorRef = editor();
    const view = await render(
      <GirpNoteFormatToolbar
        editorRef={editorRef}
        styleState={state([
          'bold',
          'underline',
          'unorderedList',
          'checkboxList',
        ])}
      />,
    );

    const selected: Record<string, boolean> = {
      Bold: true,
      Italic: false,
      Underline: true,
      'Bullet list': true,
      'Numbered list': false,
      'Checkbox list': true,
      Blockquote: false,
    };

    for (const [label, isSelected] of Object.entries(selected)) {
      expect(view.getByLabelText(label).props.accessibilityState).toEqual(
        expect.objectContaining({ selected: isSelected }),
      );
      fireEvent.press(view.getByLabelText(label));
    }

    const current = editorRef.current as unknown as Record<
      string,
      ReturnType<typeof vi.fn>
    >;
    expect(current.toggleBold).toHaveBeenCalled();
    expect(current.toggleItalic).toHaveBeenCalled();
    expect(current.toggleUnderline).toHaveBeenCalled();
    expect(current.toggleUnorderedList).toHaveBeenCalled();
    expect(current.toggleOrderedList).toHaveBeenCalled();
    expect(current.toggleCheckboxList).toHaveBeenCalledWith(true);
    expect(current.toggleBlockQuote).toHaveBeenCalled();
  });
});
