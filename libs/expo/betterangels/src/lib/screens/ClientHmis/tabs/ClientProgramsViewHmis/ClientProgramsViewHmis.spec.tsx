import { fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientProgramsViewHmis } from './ClientProgramsViewHmis';

const mocks = vi.hoisted(() => ({
  showModalScreen: vi.fn(),
  refetch: vi.fn(),
  items: [
    {
      id: 591,
      start_date: '2026-12-08',
      end_date: null,
      program: {
        name: 'Housing Program 01',
        template: { exit_screen: 259 },
      },
    },
  ],
}));

vi.mock('../../../../providers', () => ({
  useModalScreen: () => ({ showModalScreen: mocks.showModalScreen }),
}));

vi.mock('../../../../hmisDirect/hooks', () => ({
  useClientProgramsHmis: () => ({
    data: { items: mocks.items },
    debugInfo: null,
    error: null,
    isFetching: false,
    isError: false,
    isRefetching: false,
    refetch: mocks.refetch,
  }),
}));

vi.mock('../../../../hmisDirect/components', () => ({
  DebugRow: () => null,
}));

vi.mock('../../HmisEmptyState', () => ({
  HmisEmptyState: () => null,
}));

vi.mock('../../../../ui-components/InfiniteList/FocusedInfiniteList', () => ({
  FocusedInfiniteList: ({
    data,
    renderItem,
    ListEmptyComponent,
  }: {
    data: unknown[];
    renderItem: (item: unknown) => React.ReactNode;
    ListEmptyComponent: React.ReactNode;
  }) => (data.length ? data.map(renderItem) : ListEmptyComponent),
}));

vi.mock('./components', () => ({
  ProgramCard: ({
    item,
    onPress,
  }: {
    item: (typeof mocks.items)[number];
    onPress: (item: (typeof mocks.items)[number]) => void;
  }) => (
    <Pressable
      accessibilityRole="button"
      testID={`program-${item.id}`}
      onPress={() => onPress(item)}
    >
      <Text>{item.program?.name}</Text>
    </Pressable>
  ),
}));

vi.mock('./ProgramFormModalHmis', () => ({
  ProgramFormModalHmis: () => null,
}));

vi.mock('./ExitProgramModalHmis', () => ({
  ExitProgramModalHmis: () => null,
}));

vi.mock('./ProgramDetailModalHmis', () => ({
  ProgramDetailModalHmis: () => null,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  IconButton: ({
    onPress,
    testID,
  }: {
    onPress: () => void;
    testID?: string;
  }) => (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} />
  ),
  TextBold: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
  TextRegular: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('@monorepo/expo/shared/icons', () => ({
  FolderIcon: () => null,
  PlusIcon: () => null,
}));

describe('ClientProgramsViewHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens the exit modal from the program detail', async () => {
    vi.useFakeTimers();
    const view = await render(
      <ClientProgramsViewHmis hmisClientId="client-1" />,
    );

    fireEvent.press(view.getByTestId('program-591'));

    expect(mocks.showModalScreen).toHaveBeenCalledWith(
      expect.objectContaining({
        presentation: 'fullScreenModal',
        title: 'Program',
      }),
    );

    const detail = mocks.showModalScreen.mock.calls[0][0].renderContent({
      close: vi.fn(),
    });
    detail.props.onUnenroll();
    vi.runAllTimers();

    expect(mocks.showModalScreen).toHaveBeenCalledWith(
      expect.objectContaining({
        presentation: 'fullScreenModal',
        title: 'Exit program',
      }),
    );

    const exit = mocks.showModalScreen.mock.calls[1][0].renderContent({
      close: vi.fn(),
    });
    expect(exit.props.clientProgram).toBe(mocks.items[0]);
    expect(exit.props.exitScreenId).toBe(259);
    exit.props.onExited();
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('opens enrollment through the shared modal screen', async () => {
    const view = await render(
      <ClientProgramsViewHmis hmisClientId="client-1" />,
    );

    fireEvent.press(view.getByTestId('hmis-programs-enroll'));

    expect(mocks.showModalScreen).toHaveBeenCalledWith(
      expect.objectContaining({
        presentation: 'fullScreenModal',
        title: 'Enroll in a program',
        header: { closeLabel: 'Cancel' },
      }),
    );

    const content = mocks.showModalScreen.mock.calls[0][0].renderContent({
      close: vi.fn(),
    });
    content.props.onEnrolled();
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});
