import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Pressable, Text } from 'react-native';
import { useFormContext, useFormState } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientDetailRouteHmis } from '../../../hmisDirect/clientDetailRouteHmis';
import { NoteCreateHmis } from './NoteCreateHmis';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  back: vi.fn(),
  setOptions: vi.fn(),
  disablePrevention: vi.fn(),
  invalidateQueries: vi.fn(),
  showSnackbar: vi.fn(),
  applyTasks: vi.fn(),
  submitCreateNoteHmis: vi.fn(),
  // Latest values passed to `usePreventRemove`, so a test can assert whether
  // the screen currently blocks removal and can simulate a back attempt.
  preventRemove: {
    prevented: false,
    callback: null as null | ((options: { repeat: () => void }) => void),
  },
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ replace: mocks.replace, back: mocks.back }),
  useNavigation: () => ({ setOptions: mocks.setOptions }),
  usePreventRemove: (
    prevented: boolean,
    callback: (options: { repeat: () => void }) => void,
  ) => {
    mocks.preventRemove.prevented = prevented;
    mocks.preventRemove.callback = callback;

    return mocks.disablePrevention;
  },
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => [vi.fn()],
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));

vi.mock('../../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../../hmisDirect/hooks', () => ({
  useHmisApiClient: () => ({ apiClient: {} }),
}));

vi.mock('../utils/useApplyTasks', () => ({
  useApplyTasks: () => ({ applyTasks: mocks.applyTasks }),
}));

vi.mock('../pendingAttachHmis', () => ({
  buildPendingStepsHmis: () => ({ steps: [], droppedLocation: null }),
  clearPendingAttachHmis: vi.fn().mockResolvedValue(undefined),
  storePendingAttachHmis: vi.fn().mockResolvedValue(true),
}));

vi.mock('./submitCreateNoteHmis', () => ({
  emptySubmitStateHmis: () => ({ noteHmisId: null, applied: {} }),
  submitCreateNoteHmis: (args: {
    state: { noteHmisId: string | null };
    onSaved: () => void;
  }) => mocks.submitCreateNoteHmis(args),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  DiscardModal: ({
    button,
    onDiscard,
    disabled,
  }: {
    button: React.ReactNode;
    onDiscard: () => void;
    disabled?: boolean;
  }) => (
    <>
      {button}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="discard"
        accessibilityHint="test discard"
        disabled={disabled}
        onPress={onDiscard}
      >
        <Text>discard</Text>
      </Pressable>
    </>
  ),
  Form: {
    Page: ({
      actionProps,
      children,
    }: {
      actionProps: { onSubmit: () => void; cancel?: React.ReactNode };
      children: React.ReactNode;
    }) => {
      const { isDirty } = useFormState();

      return (
        <>
          {children}
          <Text>{isDirty ? 'dirty' : 'clean'}</Text>
          {actionProps.cancel}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="submit"
            accessibilityHint="test submit"
            onPress={actionProps.onSubmit}
          >
            <Text>submit</Text>
          </Pressable>
        </>
      );
    },
  },
  TextButton: () => null,
}));

vi.mock('../NoteFormHmis', async () => {
  const schema = await import('../NoteFormHmis/formSchema');

  function EditableNoteFormHmis() {
    const { setValue } = useFormContext();

    const fill = () => {
      setValue('title', 'Home visit', { shouldDirty: true });
      setValue('note', 'Met with the client.', { shouldDirty: true });
      setValue(
        'location',
        {
          latitude: 34.05,
          longitude: -118.25,
          formattedAddress: '1 Main St',
        },
        { shouldDirty: true },
      );
    };

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="fill"
        accessibilityHint="test fill"
        onPress={fill}
      >
        <Text>fill</Text>
      </Pressable>
    );
  }

  return {
    NoteFormHmis: EditableNoteFormHmis,
    NoteFormSchemaHmis: schema.NoteFormSchemaHmis,
    NoteFormSchemaOutputHmis: schema.NoteFormSchemaOutputHmis,
    getNoteFormEmptyStateHmis: schema.getNoteFormEmptyStateHmis,
  };
});

/** Simulate the router asking to pop this screen. */
const attemptLeave = async () => {
  expect(mocks.preventRemove.callback).not.toBeNull();

  const repeat = vi.fn();

  await act(async () => {
    mocks.preventRemove.callback?.({ repeat });
  });

  return repeat;
};

const renderDirty = async () => {
  const view = await render(<NoteCreateHmis clientHmisId="client-1" />);

  fireEvent.press(view.getByText('fill'));
  await waitFor(() => expect(view.getByText('dirty')).toBeTruthy());

  return view;
};

describe('NoteCreateHmis discard guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.preventRemove.prevented = false;
    mocks.preventRemove.callback = null;
    mocks.applyTasks.mockResolvedValue(undefined);
    mocks.submitCreateNoteHmis.mockImplementation(
      async ({ onSaved }: { onSaved: () => void }) => onSaved(),
    );
    vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('lets the saved note navigate away without a discard prompt', async () => {
    const view = await renderDirty();

    expect(mocks.preventRemove.prevented).toBe(true);

    fireEvent.press(view.getByText('submit'));

    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith(
        clientDetailRouteHmis('client-1'),
      ),
    );
    await waitFor(() => expect(mocks.preventRemove.prevented).toBe(false));

    expect(mocks.disablePrevention).toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('blocks a dirty form and offers the discard prompt', async () => {
    await renderDirty();

    const repeat = await attemptLeave();

    expect(Alert.alert).toHaveBeenCalledTimes(1);

    const buttons = vi.mocked(Alert.alert).mock.calls[0][2] as
      { text: string; onPress?: () => void }[] | undefined;

    await act(async () => {
      buttons?.find((button) => button.text === 'Discard')?.onPress?.();
    });

    expect(repeat).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mocks.preventRemove.prevented).toBe(false));
  });

  it('does not let a native back abandon an in-flight create', async () => {
    mocks.submitCreateNoteHmis.mockImplementation(
      () => new Promise<void>(() => undefined),
    );

    const view = await renderDirty();

    fireEvent.press(view.getByText('submit'));
    await waitFor(() => expect(mocks.preventRemove.prevented).toBe(true));

    await attemptLeave();

    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('does not prompt when a partial save is taking the user to the note', async () => {
    mocks.submitCreateNoteHmis.mockImplementation(
      async ({ state }: { state: { noteHmisId: string | null } }) => {
        state.noteHmisId = 'note-1';
        throw new Error('partial');
      },
    );

    const view = await renderDirty();

    fireEvent.press(view.getByText('submit'));

    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith({
        pathname: '/notes-hmis/[id]',
        params: { id: 'note-1', clientHmisId: 'client-1' },
      }),
    );
    await waitFor(() => expect(mocks.preventRemove.prevented).toBe(false));

    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('marks the custom discard as confirmed before navigating back', async () => {
    const view = await renderDirty();

    fireEvent.press(view.getByText('discard'));

    expect(mocks.back).toHaveBeenCalled();
    await waitFor(() => expect(mocks.preventRemove.prevented).toBe(false));
    expect(mocks.disablePrevention).toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});
