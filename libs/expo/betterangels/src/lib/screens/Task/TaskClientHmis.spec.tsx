import { render } from '@testing-library/react-native';
import { TaskClientHmis } from './TaskClientHmis';

vi.mock('../../ui-components/TaskPersonRow', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TaskPersonRow: ({
      name,
      accessibilityLabel,
    }: {
      name: string;
      accessibilityLabel?: string;
    }) =>
      React.createElement(Text, { accessibilityLabel, testID: 'person' }, name),
  };
});

vi.mock('../../hmisDirect/hooks', () => ({
  useClientPhotoHmis: () => ({
    thumbnailUri: 'https://clarity.test/api1/clients/1/photo/thumb',
    headers: { Authorization: 'Bearer token' },
  }),
}));

describe('TaskClientHmis', () => {
  it('renders the Clarity client name on the task detail', async () => {
    const view = await render(
      <TaskClientHmis
        clientHmisId="1"
        client={{ id: 1, first_name: 'Johnzo', last_name: 'Smith', image: 1 }}
      />,
    );

    expect(view.getByText('Johnzo Smith')).toBeTruthy();
    expect(view.getByLabelText('Client: Johnzo Smith')).toBeTruthy();
  });
});
