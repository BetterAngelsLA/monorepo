import { render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientHmis } from './ClientHmis';

const mocks = vi.hoisted(() => ({
  useClientProfileHmis: vi.fn(),
  showSnackbar: vi.fn(),
  dismissTo: vi.fn(),
  ErrorHmisDirect: class ErrorHmisDirect extends Error {
    status = 404;
  },
}));

vi.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ dismissTo: mocks.dismissTo }),
}));

vi.mock('../../analytics', () => ({
  useClientProfileTabView: vi.fn(),
}));

vi.mock('../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../ui-components', () => ({
  MainContainer: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('../../hmisDirect/api', () => ({
  ErrorHmisDirect: mocks.ErrorHmisDirect,
}));

vi.mock('../../hmisDirect/hooks', () => ({
  useClientProfileHmis: mocks.useClientProfileHmis,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  LoadingView: () => <Text>loading</Text>,
  Tabs: ({
    tabs,
    getLabel,
  }: {
    tabs: string[];
    getLabel: (tab: string) => string;
  }) => <Text>{tabs.map(getLabel).join(',')}</Text>,
  TextBold: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('./ClientProfileHeaderHmis', () => ({
  ClientProfileHeaderHmis: () => <Text>client header</Text>,
}));

vi.mock('./tabs/utils/renderTabComponent', () => ({
  renderTabComponent: () => <Text>tab content</Text>,
}));

describe('ClientHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports a client that Clarity no longer has and leaves the screen', async () => {
    mocks.useClientProfileHmis.mockReturnValue({
      client: undefined,
      isLoading: false,
      error: new mocks.ErrorHmisDirect('not found'),
    });

    await render(
      <ClientHmis id="544878F70" arrivedFrom="/clients/544878F70" />,
    );

    await waitFor(() =>
      expect(mocks.showSnackbar).toHaveBeenCalledWith({
        message: 'Sorry, this client profile is no longer available.',
        type: 'error',
      }),
    );
    expect(mocks.dismissTo).toHaveBeenCalledWith('/clients/544878F70');
  });

  it('renders the client, its header and every tab', async () => {
    mocks.useClientProfileHmis.mockReturnValue({
      client: { id: '1', hmisId: '544878F70', firstName: 'Robert', lastName: 'Smith' },
      isLoading: false,
      error: null,
    });

    const view = await render(<ClientHmis id="544878F70" />);

    expect(view.getByText('client header')).toBeTruthy();
    expect(
      view.getByText('Profile,Files,Notes,Locations,Tasks,History,Programs'),
    ).toBeTruthy();
    expect(view.getByText('tab content')).toBeTruthy();
  });
});
