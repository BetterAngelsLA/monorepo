import { render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TabLayout from '../app/(tabs)/_layout';

const mocks = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
}));

vi.mock('@monorepo/expo/betterangels', () => ({
  useUser: () => ({ user: mocks.user, isLoading: false }),
  ConsentModal: () => null,
  MainPlusModal: () => null,
}));

vi.mock('@monorepo/expo/shared/icons', () => {
  const Icon = () => null;
  return {
    NoteIcon: Icon,
    PlusIcon: Icon,
    TaskListIcon: Icon,
    UsersLineIcon: Icon,
    UsersSolidIcon: Icon,
  };
});

vi.mock('@monorepo/expo/shared/static', () => ({
  Colors: {
    PRIMARY_EXTRA_DARK: '#000',
    NEUTRAL_DARK: '#666',
    WHITE: '#fff',
  },
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Loading: () => null,
  TextRegular: () => null,
}));

vi.mock('expo-router', () => {
  const Screen = () => null;
  const Tabs = Object.assign(
    ({ children }: { children?: ReactNode }) => (
      <Text testID="tabs-root">tabs</Text>
    ),
    { Screen },
  );

  return {
    Redirect: ({ href }: { href: string }) => (
      <Text testID="redirect">{href}</Text>
    ),
    Tabs,
    useRouter: () => ({ navigate: vi.fn() }),
  };
});

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0, top: 0, left: 0, right: 0 }),
}));

vi.mock('../../config', () => ({
  privacyPolicyUrl: 'https://example.com/privacy',
  termsOfServiceUrl: 'https://example.com/terms',
}));

const appUser = {
  firstName: 'Pat',
  lastName: 'Lee',
  hasAcceptedTos: true,
  hasAcceptedPrivacyPolicy: true,
  isHmisUser: false,
  hasAppAccess: true,
};

describe('TabLayout', () => {
  beforeEach(() => {
    mocks.user = { ...appUser };
  });

  it('renders tabs for a user with app access', async () => {
    const view = await render(<TabLayout />);

    expect(view.getByTestId('tabs-root')).toBeTruthy();
    expect(view.queryByTestId('redirect')).toBeNull();
  });

  it('redirects to welcome when the user has no app access', async () => {
    mocks.user = { ...appUser, hasAppAccess: false };

    const view = await render(<TabLayout />);

    expect(view.getByTestId('redirect').props.children).toBe('/welcome');
    expect(view.queryByTestId('tabs-root')).toBeNull();
  });
});
