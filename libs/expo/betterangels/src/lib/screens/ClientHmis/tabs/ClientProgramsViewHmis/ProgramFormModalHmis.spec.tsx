import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgramFormModalHmis } from './ProgramFormModalHmis';

const mocks = vi.hoisted(() => ({
  createClientProgram: vi.fn(),
  showSnackbar: vi.fn(),
  onClose: vi.fn(),
  onEnrolled: vi.fn(),
  addListener: vi.fn(
    (
      _event: string,
      _handler: (event: { preventDefault: () => void }) => void,
    ) => vi.fn(),
  ),
}));

vi.mock('expo-router', () => ({
  router: {
    back: vi.fn(),
    dismissTo: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
  },
  useRouter: () => ({
    back: vi.fn(),
    dismissTo: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useNavigation: () => ({
    addListener: mocks.addListener,
    setOptions: vi.fn(),
  }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: vi.fn(),
  Stack: { Screen: () => null },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../../../../hmisDirect/hooks', () => {
  const programs = [
    {
      id: 11,
      name: 'Test Program 01 2026',
      description: '',
      template: { enroll_screen: 266 },
    },
  ];
  const screen = {
    id: 266,
    name: '2026 Clarity Project Enrollment',
    screenFields: [
      {
        id: 1,
        type: 1,
        display_name: 'Project Start Date',
        check: 2,
        hidden: 0,
        sort: 1,
        field: { name: 'program_date', ref_field_type: 4 },
        options: [],
      },
      {
        id: 2,
        type: 1,
        display_name: 'Type of Residence',
        check: 2,
        hidden: 0,
        sort: 2,
        field: { name: 'prior_residence', ref_field_type: 8 },
        options: [
          { id: 1, value_name: 'Select', code: '' },
          { id: 2, value_name: 'Place not meant for habitation', code: '116' },
        ],
      },
      {
        id: 4,
        type: 1,
        display_name: 'Conditional detail',
        check: 0,
        hidden: 0,
        sort: 4,
        field: { name: 'conditional_detail', ref_field_type: 1 },
        constraintConditions: "isEqualCondition('prior_residence','999')",
        options: [],
      },
      {
        id: 3,
        type: 1,
        display_name: 'Sex',
        check: 2,
        hidden: 0,
        sort: 3,
        field: { name: 'sex', ref_field_type: 8 },
        options: [
          { id: 3, value_name: 'Select', code: '' },
          { id: 4, value_name: 'Female', code: '0' },
        ],
      },
    ],
  };
  const form = {
    screen,
    emptyScreenValues: {
      program_date: '2026-12-07',
      prior_residence: 116,
      sex: 0,
      program_hh_marker: 1,
      program_type_marker: 7,
      client_hoh_or_adult: 1,
    },
  };

  return {
    useHmisApiClient: () => ({
      apiClient: { createClientProgram: mocks.createClientProgram },
    }),
    useAvailableProgramsHmis: () => ({
      data: { items: programs },
      isLoading: false,
      error: null,
    }),
    useProgramEnrolmentFormHmis: () => ({
      data: form,
      isLoading: false,
      error: null,
    }),
  };
});

vi.mock('../../../../hooks/snackbar/useSnackbar', () => ({
  default: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  BasicInput: ({ label, value }: { label: string; value: string }) => (
    <Text>{`${label}:${value}`}</Text>
  ),
  Button: ({
    title,
    onPress,
    disabled,
  }: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="test control"
      onPress={onPress}
      disabled={disabled}
    >
      <Text>{title}</Text>
    </Pressable>
  ),
  Checkbox: () => null,
  DatePicker: ({ label }: { label: string }) => <Text>{label}</Text>,
  Picker: ({ selectedValue }: { selectedValue: string | null }) => (
    <Text>{`picker:${selectedValue ?? ''}`}</Text>
  ),
  TextBold: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
  TextButton: ({ title, onPress }: { title: string; onPress: () => void }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="test control"
      onPress={onPress}
    >
      <Text>{title}</Text>
    </Pressable>
  ),
  TextRegular: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

describe('ProgramFormModalHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClientProgram.mockResolvedValue({});
    mocks.onEnrolled.mockResolvedValue(undefined);
  });

  it('uses the program, screen and defaults Clarity returns', async () => {
    const view = await render(
      <ProgramFormModalHmis
        clientHmisId="client-1"
        onClose={mocks.onClose}
        onEnrolled={mocks.onEnrolled}
      />,
    );

    await waitFor(() => expect(view.getByText('picker:116')).toBeTruthy());
    await waitFor(() => expect(view.getByText('picker:0')).toBeTruthy());
    expect(view.queryByText('Conditional detail')).toBeNull();

    fireEvent.press(view.getByText('Enroll'));

    await waitFor(() =>
      expect(mocks.createClientProgram).toHaveBeenCalledWith(
        'client-1',
        expect.objectContaining({
          programId: 11,
          bed_assignment_id: null,
          familyMembersBeds: {},
          InitialOccupancyForm: { startDate: null },
          screenValues: expect.objectContaining({
            program_date: '2026-12-07',
            prior_residence: 116,
            sex: 0,
            program_hh_marker: 1,
            program_type_marker: 7,
            client_hoh_or_adult: 1,
            disabledFields: expect.stringContaining('conditional_detail'),
          }),
        }),
      ),
    );
    expect(mocks.onEnrolled).toHaveBeenCalledTimes(1);
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
    expect(mocks.showSnackbar).toHaveBeenCalledWith({
      message: 'Enrolled in Test Program 01 2026.',
      type: 'success',
    });
  });

  it('keeps the form open and surfaces a failed write', async () => {
    mocks.createClientProgram.mockRejectedValue(
      new Error('The enrollment was not accepted.'),
    );

    const view = await render(
      <ProgramFormModalHmis
        clientHmisId="client-1"
        onClose={mocks.onClose}
        onEnrolled={mocks.onEnrolled}
      />,
    );

    fireEvent.press(view.getByText('Enroll'));

    await waitFor(() =>
      expect(view.getByText('The enrollment was not accepted.')).toBeTruthy(),
    );
    expect(mocks.onClose).not.toHaveBeenCalled();
    expect(mocks.onEnrolled).not.toHaveBeenCalled();
  });

  it('blocks dismissal while submitting and releases the guard on success', async () => {
    let finishEnrollment: (value: unknown) => void = () => undefined;
    mocks.createClientProgram.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishEnrollment = resolve;
        }),
    );

    const view = await render(
      <ProgramFormModalHmis
        clientHmisId="client-1"
        onClose={mocks.onClose}
        onEnrolled={mocks.onEnrolled}
      />,
    );

    fireEvent.press(view.getByText('Enroll'));

    await waitFor(() =>
      expect(mocks.addListener).toHaveBeenCalledWith(
        'beforeRemove',
        expect.any(Function),
      ),
    );
    const handler = mocks.addListener.mock.calls.find(
      ([event]) => event === 'beforeRemove',
    )?.[1];

    if (!handler) {
      throw new Error('beforeRemove handler was not registered');
    }

    const blocked = { preventDefault: vi.fn() };
    handler(blocked);
    expect(blocked.preventDefault).toHaveBeenCalledTimes(1);

    finishEnrollment({});
    await waitFor(() => expect(mocks.onClose).toHaveBeenCalled());

    const released = { preventDefault: vi.fn() };
    handler(released);
    expect(released.preventDefault).not.toHaveBeenCalled();
  });
});
