import { render } from '@testing-library/react-native';
import {
  ClarityNoteBodyHmis,
  hasClarityNoteBodyHmis,
} from './ClarityNoteBodyHmis';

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
  it('strips disallowed tags and attributes before rendering', async () => {
    const view = await render(
      <ClarityNoteBodyHmis html="<p><strong>Bold</strong><script>alert(1)</script><a href='https://x' onclick='bad()'>link</a></p>" />,
    );

    expect(view.getByTestId('enriched-body').props.children).toBe(
      '<p><strong>Bold</strong>link</p>',
    );
  });

  it('renders pre-sanitized HTML and lets it win over raw html', async () => {
    const view = await render(
      <ClarityNoteBodyHmis
        safeHtml="<p><strong>Safe</strong></p>"
        html="<p>Raw</p>"
      />,
    );

    expect(view.getByTestId('enriched-body').props.children).toBe(
      '<p><strong>Safe</strong></p>',
    );
  });

  it('keeps structural-only checkbox bodies visible', () => {
    expect(
      hasClarityNoteBodyHmis('<ul data-type="checkbox"><li checked></li></ul>'),
    ).toBe(true);
  });

  it('renders nothing for empty HTML', async () => {
    const view = await render(<ClarityNoteBodyHmis html="" />);

    expect(view.toJSON()).toBeNull();
  });

  it('reports empty and markup-only bodies as not renderable', () => {
    expect(hasClarityNoteBodyHmis('')).toBe(false);
    expect(hasClarityNoteBodyHmis('<p><br /></p>')).toBe(false);
    expect(hasClarityNoteBodyHmis('<p><strong>Bold</strong></p>')).toBe(true);
  });

  it('renders nothing for an empty paragraph', async () => {
    const view = await render(<ClarityNoteBodyHmis html="<p><br /></p>" />);

    expect(view.toJSON()).toBeNull();
  });
});
