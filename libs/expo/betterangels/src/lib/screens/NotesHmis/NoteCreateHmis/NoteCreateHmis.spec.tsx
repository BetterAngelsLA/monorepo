import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Pressable, Text } from 'react-native';
import { useFormContext, useFormState } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientDetailRouteHmis } from '../../../hmisDirect/clientDetailRouteHmis';
import { NoteCreateHmis } from './NoteCreateHmis';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  back: vi.fn(),
  addListener: vi.fn(),
  invalidateQueries: vi.fn(),
  showSnackbar: vi.fn(),
  applyTasks: vi.fn(),
  submitCreateNoteHmis: vi.fn(),
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ replace: mocks.replace, back: mocks.back }),
  useNavigation: () => ({
    addListener: mocks.addListener,
    setOptions: vi.fn(),
  }),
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

describe('NoteCreateHmis discard guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.addListener.mockReturnValue(vi.fn());
    mocks.applyTasks.mockResolvedValue(undefined);
    mocks.submitCreateNoteHmis.mockImplementation(
      async ({ onSaved }: { onSaved: () => void }) => onSaved(),
    );
    vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('lets the saved note navigate away without a discard prompt', async () => {
    const onBeforeRemove = vi.fn();
    mocks.addListener.mockImplementation((_event: string, handler: unknown) => {
      onBeforeRemove.mockImplementation(handler as () => void);
      return vi.fn();
    });
    mocks.replace.mockImplementation(() => {
      // Clarity's `replace` is what fires `beforeRemove`; the guard must
      // already know the note is saved by this point.
      const navigationEvent = { preventDefault: vi.fn(), data: { action: {} } };
      onBeforeRemove(navigationEvent);
      expect(navigationEvent.preventDefault).not.toHaveBeenCalled();
    });

    const view = await render(<NoteCreateHmis clientHmisId="client-1" />);

    fireEvent.press(view.getByText('fill'));
    await waitFor(() => expect(view.getByText('dirty')).toBeTruthy());

    const dirtyEvent = { preventDefault: vi.fn(), data: { action: {} } };
    onBeforeRemove(dirtyEvent);
    expect(dirtyEvent.preventDefault).toHaveBeenCalledTimes(1);

    fireEvent.press(view.getByText('submit'));

    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith(
        clientDetailRouteHmis('client-1'),
      ),
    );

    const savedEvent = { preventDefault: vi.fn(), data: { action: {} } };
    onBeforeRemove(savedEvent);
    expect(savedEvent.preventDefault).not.toHaveBeenCalled();
  });
});

it('does not let a native back abandon an in-flight create', async () => {
  mocks.submitCreateNoteHmis.mockImplementation(
    () => new Promise<void>(() => undefined),
  );
  const onBeforeRemove = vi.fn();
  mocks.addListener.mockImplementation((_event: string, handler: unknown) => {
    onBeforeRemove.mockImplementation(handler as () => void);
    return vi.fn();
  });

  const view = await render(<NoteCreateHmis clientHmisId="client-1" />);

  fireEvent.press(view.getByText('fill'));
  await waitFor(() => expect(view.getByText('dirty')).toBeTruthy());
  fireEvent.press(view.getByText('submit'));

  const event = { preventDefault: vi.fn(), data: { action: {} } };
  onBeforeRemove(event);
  expect(event.preventDefault).toHaveBeenCalledTimes(1);
});

it('does not prompt when a partial save is taking the user to the note', async () => {
  mocks.submitCreateNoteHmis.mockImplementation(
    async ({ state }: { state: { noteHmisId: string | null } }) => {
      state.noteHmisId = 'note-1';
      throw new Error('partial');
    },
  );
  const onBeforeRemove = vi.fn();
  mocks.addListener.mockImplementation((_event: string, handler: unknown) => {
    onBeforeRemove.mockImplementation(handler as () => void);
    return vi.fn();
  });

  const view = await render(<NoteCreateHmis clientHmisId="client-1" />);

  fireEvent.press(view.getByText('fill'));
  await waitFor(() => expect(view.getByText('dirty')).toBeTruthy());
  fireEvent.press(view.getByText('submit'));

  await waitFor(() =>
    expect(mocks.replace).toHaveBeenCalledWith({
      pathname: '/notes-hmis/[id]',
      params: { id: 'note-1', clientHmisId: 'client-1' },
    }),
  );

  const event = { preventDefault: vi.fn(), data: { action: {} } };
  onBeforeRemove(event);
  expect(event.preventDefault).not.toHaveBeenCalled();
});

it('marks the custom discard as confirmed before navigating back', async () => {
  const onBeforeRemove = vi.fn();
  mocks.addListener.mockImplementation((_event: string, handler: unknown) => {
    onBeforeRemove.mockImplementation(handler as () => void);
    return vi.fn();
  });

  const view = await render(<NoteCreateHmis clientHmisId="client-1" />);

  fireEvent.press(view.getByText('fill'));
  await waitFor(() => expect(view.getByText('dirty')).toBeTruthy());
  fireEvent.press(view.getByText('discard'));

  expect(mocks.back).toHaveBeenCalled();
  const event = { preventDefault: vi.fn(), data: { action: {} } };
  onBeforeRemove(event);
  expect(event.preventDefault).not.toHaveBeenCalled();
});
