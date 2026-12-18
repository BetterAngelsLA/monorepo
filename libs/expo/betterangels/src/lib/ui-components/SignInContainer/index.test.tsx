import { render, screen, waitFor } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SignInContainer from './index';

const mocks = vi.hoisted(() => ({
  user: undefined as { hasAppAccess: boolean } | undefined,
  replace: vi.fn(),
  dismissAll: vi.fn(),
  canGoBack: vi.fn(() => false),
  navigate: vi.fn(),
  refetchFeatureFlags: vi.fn(),
  switchEnvironment: vi.fn(),
}));

vi.mock('../../hooks', () => ({
  useUser: () => ({ user: mocks.user }),
}));

vi.mock('@monorepo/ba-platform', () => ({
  useEnvironment: () => ({
    environment: 'production',
    switchEnvironment: mocks.switchEnvironment,
  }),
}));

vi.mock('@monorepo/react/shared', () => ({
  useFeatureControls: () => ({
    refetchFeatureFlags: mocks.refetchFeatureFlags,
  }),
}));

vi.mock('@monorepo/expo/shared/static', () => ({
  Colors: { WHITE: '#ffffff' },
  Spacings: { sm: 8, md: 16 },
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  RNKeyboardAwareScrollView: ({ children }: { children?: ReactNode }) => (
    <>{children}</>
  ),
  TextBold: ({ children }: { children?: ReactNode }) => <Text>{children}</Text>,
  TextRegular: ({ children }: { children?: ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('expo-router', async () => {
  const { Text: RNText } = await import('react-native');

  return {
    Link: ({ children }: { children?: ReactNode }) => (
      <RNText>{children}</RNText>
    ),
    router: {
      replace: mocks.replace,
      dismissAll: mocks.dismissAll,
      canGoBack: mocks.canGoBack,
      navigate: mocks.navigate,
    },
  };
});

function renderSignInContainer() {
  return render(
    <SignInContainer termsOfServiceUrl="" privacyPolicyUrl="">
      <Text>Sign in</Text>
    </SignInContainer>,
  );
}

describe('SignInContainer app-access redirect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = undefined;
    mocks.canGoBack.mockReturnValue(false);
  });

  it('sends a user with app access to the tabs', async () => {
    mocks.user = { hasAppAccess: true };

    await renderSignInContainer();

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/'));
    expect(mocks.refetchFeatureFlags).toHaveBeenCalledTimes(1);
  });

  it('sends a user without app access to welcome', async () => {
    mocks.user = { hasAppAccess: false };

    await renderSignInContainer();

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/welcome'));
    expect(mocks.refetchFeatureFlags).toHaveBeenCalledTimes(1);
  });

  it('collapses the stack before redirecting', async () => {
    mocks.user = { hasAppAccess: true };
    mocks.canGoBack.mockReturnValue(true);

    await renderSignInContainer();

    await waitFor(() => expect(mocks.dismissAll).toHaveBeenCalled());
    expect(mocks.replace).toHaveBeenCalledWith('/');
  });

  it('does not redirect while signed out', async () => {
    await renderSignInContainer();

    expect(screen.getByTestId('sign-in-screen')).toBeOnTheScreen();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
