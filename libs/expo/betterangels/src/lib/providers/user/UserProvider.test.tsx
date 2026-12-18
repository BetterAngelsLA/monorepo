import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { configureActiveOrgStorage } from '@monorepo/ba-platform';
import {
  ReferralPermissions,
  UserOrganizationPermissions,
} from '@monorepo/ba-platform/permissions';
import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UserProvider, { useUser } from './UserProvider';

vi.mock('@monorepo/ba-platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@monorepo/ba-platform')>()),
  useApiConfig: () => ({ apiUrl: 'https://user-provider-test.invalid' }),
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ back: vi.fn(), navigate: vi.fn(), replace: vi.fn() }),
}));

type OrgPermissions = readonly string[] | undefined;

function currentUser(organizations: OrgPermissions[]) {
  return {
    currentUser: {
      __typename: 'CurrentUserType',
      id: 'user-1',
      username: 'tester',
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.test',
      organizations: organizations.map((permissions, index) => ({
        __typename: 'CurrentUserOrganizationType',
        id: `org-${index + 1}`,
        name: `Organization ${index + 1}`,
        permissions: permissions ?? [],
      })),
      hasAcceptedTos: true,
      hasAcceptedPrivacyPolicy: true,
      isHmisUser: false,
    },
  };
}

function UserProbe() {
  const { user } = useUser();

  if (!user) return <Text testID="user-probe">no-user</Text>;

  return (
    <Text testID="user-probe">
      {JSON.stringify({
        hasAppAccess: user.hasAppAccess,
        permissions: user.organizations.map((org) => org.permissions),
      })}
    </Text>
  );
}

async function renderUser(organizations: OrgPermissions[]) {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      () =>
        new Observable((observer) => {
          observer.next({ data: currentUser(organizations) });
          observer.complete();
        }),
    ),
  });

  await render(
    <ApolloProvider client={client}>
      <UserProvider>
        <UserProbe />
      </UserProvider>
    </ApolloProvider>,
  );

  await waitFor(() =>
    expect(screen.getByTestId('user-probe').props.children).toContain(
      'hasAppAccess',
    ),
  );

  return JSON.parse(screen.getByTestId('user-probe').props.children) as {
    hasAppAccess: boolean;
    permissions: string[][];
  };
}

describe('UserProvider.hasAppAccess', () => {
  beforeEach(() => {
    configureActiveOrgStorage({ get: () => null, set: vi.fn() });
  });

  it('is false with no organizations', async () => {
    const state = await renderUser([]);

    expect(state.hasAppAccess).toBe(false);
    expect(state.permissions).toEqual([]);
  });

  it('is false when the organizations have no app-access permission', async () => {
    const state = await renderUser([[ReferralPermissions.View]]);

    expect(state.hasAppAccess).toBe(false);
  });

  it('is true when only one of several organizations carries app access', async () => {
    const state = await renderUser([
      [ReferralPermissions.View],
      [UserOrganizationPermissions.AccessBetterangelsApp],
    ]);

    expect(state.hasAppAccess).toBe(true);
  });

  it('ignores unknown permission strings without affecting the gate', async () => {
    const state = await renderUser([
      [
        UserOrganizationPermissions.AccessBetterangelsApp,
        'notes.future_permission',
      ],
    ]);

    expect(state.hasAppAccess).toBe(true);
    expect(state.permissions).toEqual([
      [UserOrganizationPermissions.AccessBetterangelsApp],
    ]);
  });

  it('does not treat an unknown permission as app access', async () => {
    const state = await renderUser([['notes.future_permission']]);

    expect(state.hasAppAccess).toBe(false);
    expect(state.permissions).toEqual([[]]);
  });
});
