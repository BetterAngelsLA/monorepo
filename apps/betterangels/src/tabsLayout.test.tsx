import { render, screen } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TabLayout from './app/(tabs)/_layout';

const mocks = vi.hoisted(() => ({
  user: undefined as
    | {
        hasAppAccess: boolean;
        isHmisUser: boolean;
        hasAcceptedTos: boolean;
        hasAcceptedPrivacyPolicy: boolean;
        firstName: string;
        lastName: string;
        organizations: { id: string; name: string; permissions: string[] }[];
      }
    | undefined,
  isLoading: false,
  navigate: vi.fn(),
}));

vi.mock('expo-router', async () => {
  const { Text, View } = await import('react-native');
  const Tabs = Object.assign(
    ({ children }: { children?: ReactNode }) => (
      <View testID="tabs-mock">{children}</View>
    ),
    { Screen: () => null },
  );

  return {
    Redirect: ({ href }: { href: string }) => (
      <Text testID="redirect">{href}</Text>
    ),
    Tabs,
    useRouter: () => ({ navigate: mocks.navigate }),
  };
});

vi.mock('@monorepo/expo/betterangels', () => ({
  ConsentModal: () => null,
  MainPlusModal: () => null,
  useUser: () => ({ user: mocks.user, isLoading: mocks.isLoading }),
}));

vi.mock('@monorepo/expo/shared/icons', () => ({
  NoteIcon: () => null,
  PlusIcon: () => null,
  TaskListIcon: () => null,
  UsersLineIcon: () => null,
  UsersSolidIcon: () => null,
}));

vi.mock('@monorepo/expo/shared/static', () => ({
  Colors: {
    PRIMARY: '#000000',
    PRIMARY_DARK: '#000000',
    PRIMARY_EXTRA_DARK: '#000000',
    NEUTRAL_DARK: '#000000',
    WHITE: '#ffffff',
  },
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Loading: () => null,
  TextRegular: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

vi.mock('../config', () => ({
  privacyPolicyUrl: '',
  termsOfServiceUrl: '',
}));

function appUser(hasAppAccess: boolean) {
  return {
    hasAppAccess,
    isHmisUser: false,
    hasAcceptedTos: true,
    hasAcceptedPrivacyPolicy: true,
    firstName: 'Test',
    lastName: 'User',
    organizations: [{ id: 'org-1', name: 'Organization 1', permissions: [] }],
  };
}

describe('TabLayout app-access gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = undefined;
    mocks.isLoading = false;
  });

  it('redirects a signed-in user without app access to welcome', async () => {
    mocks.user = appUser(false);

    await render(<TabLayout />);

    expect(screen.getByTestId('redirect').props.children).toBe('/welcome');
    expect(screen.queryByTestId('tabs-mock')).toBeNull();
  });

  it('renders the tabs for a user with app access', async () => {
    mocks.user = appUser(true);

    await render(<TabLayout />);

    expect(screen.getByTestId('tabs-mock')).toBeTruthy();
    expect(screen.queryByTestId('redirect')).toBeNull();
  });

  it('redirects a signed-out user to auth', async () => {
    await render(<TabLayout />);

    expect(screen.getByTestId('redirect').props.children).toBe('/auth');
  });
});
