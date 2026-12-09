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
          {
            id: 2,
            type: 1,
            display_name: 'Physical Disability',
            field: { name: 'health_phys_disability', ref_field_type: 6 },
          },
          {
            id: 3,
            type: 1,
            display_name: 'Hidden answer',
            field: { name: 'hidden_answer' },
            hidden: 1,
          },
        ],
      },
      screenValues: {
        prior_residence: '116',
        health_phys_disability: '1',
        hidden_answer: 'do not show',
      },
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
    template: { exit_screen: 259 },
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
    expect(view.getByText('Program information')).toBeTruthy();
    expect(view.getByText('Prior residence')).toBeTruthy();
    expect(view.getByText('Rental by client')).toBeTruthy();
    expect(view.getByText('Physical Disability')).toBeTruthy();
    expect(view.getByText('Yes')).toBeTruthy();
    expect(view.queryByText('Hidden answer')).toBeNull();

    fireEvent.press(view.getByTestId('hmis-program-unenroll'));

    expect(onUnenroll).toHaveBeenCalledTimes(1);
  });

  it('shows the staff already returned with the enrollment', async () => {
    const view = await render(
      <ProgramDetailModalHmis
        clientHmisId="client-1"
        item={{
          ...activeItem,
          user: { first_name: 'Mike', last_name: 'Feldberg' },
          referralNotDeleted: {
            user: { first_name: 'Paul', last_name: 'Vecchio' },
          },
        }}
        onUnenroll={vi.fn()}
      />,
    );

    expect(view.getByText('Enrolled by')).toBeTruthy();
    expect(view.getByText('Mike Feldberg')).toBeTruthy();
    expect(view.getByText('Referred by')).toBeTruthy();
    expect(view.getByText('Paul Vecchio')).toBeTruthy();
  });

  it('hides the unenroll action after the program has exited', async () => {
    const view = await render(
      <ProgramDetailModalHmis
        clientHmisId="client-1"
        item={{ ...activeItem, end_date: '2026-12-09' }}
        onUnenroll={vi.fn()}
      />,
    );

    expect(view.getByText('Housing Program 01')).toBeTruthy();
    expect(view.queryByTestId('hmis-program-unenroll')).toBeNull();
  });
});
