import { fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import type { HmisDirectClientProgramItem } from '../../../../hmisDirect/api/types';
import { ProgramDetailModalHmis } from './ProgramDetailModalHmis';

vi.mock('../../../../hmisDirect/hooks', () => ({
  useProgramEnrollmentAnswersHmis: () => ({
    data: {
      screen: {
        screenFields: [
          {
            id: 1,
            type: 1,
            display_name: 'Prior residence',
            field: { name: 'prior_residence', ref_field_type: 8 },
            options: [{ code: '116', value_name: 'Rental by client' }],
          },
        ],
      },
      screenValues: { prior_residence: '116' },
    },
    isLoading: false,
  }),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Button: ({
    title,
    onPress,
    testID,
  }: {
    title: string;
    onPress: () => void;
    testID?: string;
  }) => (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress}>
      <Text>{title}</Text>
    </Pressable>
  ),
  TextBold: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
  TextRegular: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

const activeItem: HmisDirectClientProgramItem = {
  id: 589,
  start_date: '2026-12-08',
  end_date: null,
  agency: { name: 'System' },
  program: {
    name: 'Housing Program 01',
    agency: { name: 'System' },
    category: { value_name: 'PH – Housing with Services' },
  },
};

describe('ProgramDetailModalHmis', () => {
  it('shows the details and unenroll action for an active program', async () => {
    const onUnenroll = vi.fn();
    const view = await render(
      <ProgramDetailModalHmis
        clientHmisId="client-1"
        item={activeItem}
        onUnenroll={onUnenroll}
      />,
    );

    expect(view.getByText('Housing Program 01')).toBeTruthy();
    expect(view.getByText('PH – Housing with Services')).toBeTruthy();
    expect(view.getByText('Active')).toBeTruthy();
    expect(view.getByText('Enrollment')).toBeTruthy();
    expect(view.getByText('589')).toBeTruthy();
    expect(view.getByText('Enrollment details')).toBeTruthy();
    expect(view.getByText('Prior residence')).toBeTruthy();
    expect(view.getByText('Rental by client')).toBeTruthy();

    fireEvent.press(view.getByTestId('hmis-program-unenroll'));

    expect(onUnenroll).toHaveBeenCalledTimes(1);
  });

  it('hides the unenroll action after the program has exited', async () => {
    const view = await render(
      <ProgramDetailModalHmis
        clientHmisId="client-1"
        item={{ ...activeItem, end_date: '2026-12-09' }}
        onUnenroll={vi.fn()}
      />,
    );

    expect(view.getByText('Exited')).toBeTruthy();
    expect(view.queryByTestId('hmis-program-unenroll')).toBeNull();
  });
});
