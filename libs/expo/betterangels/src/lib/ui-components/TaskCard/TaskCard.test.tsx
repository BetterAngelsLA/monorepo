import { fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { TaskCard } from './TaskCard';

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    TextBold: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
    TextRegular: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

vi.mock('../TaskStatusBtn', () => ({ default: () => null }));

vi.mock('../TaskPersonRow', () => ({
  TaskPersonRow: ({
    name,
    avatarHeaders,
    onPress,
  }: {
    name: string;
    avatarHeaders?: Record<string, string> | null;
    onPress?: () => void;
  }) => (
    <Pressable
      testID={`person-${name}`}
      accessibilityRole="button"
      onPress={onPress}
    >
      <Text>{name}</Text>
      <Text testID={`headers-${name}`}>{String(!!avatarHeaders)}</Text>
    </Pressable>
  ),
}));

const task: Record<string, unknown> = {
  id: 't1',
  clientHmisId: '',
  createdAt: '2026-12-08',
  updatedAt: '2026-12-08',
  createdBy: { id: 'u1', firstName: 'Paul', lastName: 'Vecchio' },
  status: 'TO_DO',
};

describe('TaskCard client resolution', () => {
  it('prefers the task client profile', async () => {
    const onClientPress = vi.fn();
    const view = await render(
      <TaskCard
        task={
          {
            ...task,
            clientProfile: {
              id: 'client-1',
              firstName: 'Ada',
              lastName: 'Lovelace',
            },
            clientHmisId: 'hmis-1',
          } as never
        }
        onClientPress={onClientPress}
      />,
    );

    expect(view.getByText('Ada Lovelace')).toBeTruthy();
    fireEvent.press(view.getByTestId('person-Ada Lovelace'));
    expect(onClientPress).toHaveBeenCalledWith('client-1');
  });

  it('falls back to the override when the profile name is empty', async () => {
    const onClientPress = vi.fn();
    const view = await render(
      <TaskCard
        task={
          {
            ...task,
            clientProfile: { id: 'client-1', firstName: '', lastName: '' },
            clientHmisId: 'hmis-1',
          } as never
        }
        clientOverride={{ id: 'hmis-1', name: 'Clarity Client' }}
        onClientPress={onClientPress}
      />,
    );

    expect(view.getByText('Clarity Client')).toBeTruthy();
    fireEvent.press(view.getByTestId('person-Clarity Client'));
    expect(onClientPress).toHaveBeenCalledWith('hmis-1');
  });

  it('uses the resolved Clarity override and its photo headers', async () => {
    const onClientPress = vi.fn();
    const view = await render(
      <TaskCard
        task={{ ...task, clientHmisId: 'hmis-1' } as never}
        clientOverride={{
          id: 'hmis-1',
          name: 'Clarity Client',
          photoHeaders: { Authorization: 'Bearer token' },
        }}
        onClientPress={onClientPress}
      />,
    );

    expect(view.getByText('Clarity Client')).toBeTruthy();
    expect(view.getByTestId('headers-Clarity Client').props.children).toBe(
      'true',
    );
    fireEvent.press(view.getByTestId('person-Clarity Client'));
    expect(onClientPress).toHaveBeenCalledWith('hmis-1');
  });

  it('renders no client row when only an unresolvable id exists', async () => {
    const view = await render(
      <TaskCard task={{ ...task, clientHmisId: 'hmis-1' } as never} />,
    );

    expect(view.queryByTestId('person-undefined')).toBeNull();
    expect(view.queryByText('Client')).toBeNull();
  });
});
