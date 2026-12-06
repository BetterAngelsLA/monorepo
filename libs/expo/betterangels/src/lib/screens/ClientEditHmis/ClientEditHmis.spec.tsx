import { render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientEditHmis } from './ClientEditHmis';

const mocks = vi.hoisted(() => ({
  showSnackbar: vi.fn(),
  dismissTo: vi.fn(),
  parseAsSectionKeyHmis: vi.fn(),
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: mocks.dismissTo }),
  useNavigation: () => ({ setOptions: vi.fn() }),
}));

vi.mock('../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../hmisDirect/hooks', () => ({
  useHmisApiClient: () => ({ apiClient: {} }),
  useClientProfileHmis: () => ({ client: undefined, isLoading: true }),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  LoadingView: () => <Text>loading</Text>,
}));

vi.mock('./basicForms/config', () => ({
  formConfigHmis: {},
  parseAsSectionKeyHmis: mocks.parseAsSectionKeyHmis,
}));

describe('ClientEditHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns to the client instead of crashing on a section Clarity cannot edit', async () => {
    mocks.parseAsSectionKeyHmis.mockReturnValue(null);

    await render(<ClientEditHmis id="544878F70" componentName="ImportantNotes" />);

    await waitFor(() =>
      expect(mocks.showSnackbar).toHaveBeenCalledWith({
        message: 'This section is no longer available.',
        type: 'error',
      }),
    );
    expect(mocks.dismissTo).toHaveBeenCalledWith('/client/544878F70');
  });
});
