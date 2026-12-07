import { render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import NoteForm, { type NoteFormProps } from './NoteForm';
import type { TNoteFormInputs } from './schema';

const mocks = vi.hoisted(() => ({
  bottomActions: undefined as
    | { isLoading?: boolean; optionalAction?: ReactNode }
    | undefined,
  textButtons: {} as Record<
    string,
    { disabled?: boolean; onPress?: () => void }
  >,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  BottomActions: (props: {
    isLoading?: boolean;
    optionalAction?: ReactNode;
  }) => {
    mocks.bottomActions = props;

    return <>{props.optionalAction}</>;
  },
  DiscardModal: () => null,
  TextButton: (props: {
    title: string;
    disabled?: boolean;
    onPress?: () => void;
  }) => {
    mocks.textButtons[props.title] = props;

    return <Text>{props.title}</Text>;
  },
}));

vi.mock('../../ui-components', () => ({
  MainScrollContainer: ({ children }: { children?: ReactNode }) => (
    <>{children}</>
  ),
  NoteTasks: () => null,
  RequestedProvidedServices: () => null,
}));

vi.mock('./DateAndTime', () => ({ default: () => null }));
vi.mock('./DeleteNote', () => ({ default: () => null }));
vi.mock('./Location', () => ({ default: () => null }));
vi.mock('./PublicNote', () => ({ default: () => null }));
vi.mock('./Purpose', () => ({ default: () => null }));
vi.mock('./Team', () => ({ default: () => null }));

const form = { location: { id: 'location-1' } } as unknown as TNoteFormInputs;

function renderForm(isSaving?: boolean) {
  return render(
    <NoteForm
      form={form}
      setValue={vi.fn() as unknown as NoteFormProps['setValue']}
      mode="create"
      clientProfileId="client-1"
      isSubmitted={false}
      isSaving={isSaving}
      onCancel={vi.fn()}
      onSaveDraft={vi.fn()}
      onSubmit={vi.fn()}
    />,
  );
}

beforeEach(() => {
  mocks.bottomActions = undefined;
  mocks.textButtons = {};
});

it('disables both save actions while saving', async () => {
  await renderForm(true);

  expect(mocks.bottomActions?.isLoading).toBe(true);
  expect(mocks.textButtons['Save as Draft']?.disabled).toBe(true);
});

it('leaves both save actions enabled when idle', async () => {
  await renderForm(false);

  expect(mocks.bottomActions?.isLoading).toBe(false);
  expect(mocks.textButtons['Save as Draft']?.disabled).toBe(false);
});
