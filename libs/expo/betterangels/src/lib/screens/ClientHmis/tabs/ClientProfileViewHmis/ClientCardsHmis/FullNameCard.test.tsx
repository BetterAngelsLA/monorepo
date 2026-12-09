import { render } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';
import { FullNameCardHmis } from './FullNameCard';

vi.mock('../../../../../ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    ClientProfileCardContainer: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    ClientProfileCard: ({
      items,
    }: {
      items: { header?: string[]; rows: string[][] }[];
    }) =>
      React.createElement(
        Text,
        { testID: 'card' },
        items
          .map((item) => `${item.header?.[0] ?? ''}:${item.rows[0]?.[0] ?? ''}`)
          .join('|'),
      ),
  };
});

describe('FullNameCardHmis', () => {
  it('renders the Clarity personal id', async () => {
    const view = await render(
      <FullNameCardHmis
        client={
          {
            firstName: 'Johnzo',
            lastName: 'Smith',
            personalId: 'P-42',
          } as never
        }
      />,
    );

    expect(view.getByTestId('card').props.children).toContain(
      'Personal ID:P-42',
    );
  });
});
