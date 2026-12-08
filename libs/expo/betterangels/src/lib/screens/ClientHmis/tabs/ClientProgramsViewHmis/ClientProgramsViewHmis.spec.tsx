import { fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientProgramsViewHmis } from './ClientProgramsViewHmis';

const mocks = vi.hoisted(() => ({
  showModalScreen: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('../../../../providers', () => ({
  useModalScreen: () => ({ showModalScreen: mocks.showModalScreen }),
}));

vi.mock('../../../../hmisDirect/hooks', () => ({
  useClientProgramsHmis: () => ({
    data: { items: [] },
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
    ListEmptyComponent,
  }: {
    ListEmptyComponent: React.ReactNode;
  }) => ListEmptyComponent,
}));

vi.mock('./components', () => ({
  ProgramCard: () => null,
}));

vi.mock('./ProgramFormModalHmis', () => ({
  ProgramFormModalHmis: () => null,
}));

vi.mock('./ExitProgramModalHmis', () => ({
  ExitProgramModalHmis: () => null,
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

vi.mock('@monorepo/expo/shared/icons', () => ({
  FolderIcon: () => null,
}));

describe('ClientProgramsViewHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
