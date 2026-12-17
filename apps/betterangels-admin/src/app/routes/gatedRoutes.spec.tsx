import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import {
  clearActiveOrgId,
  getActiveOrgId,
  UserProvider,
} from '@monorepo/ba-platform';
import {
  TeamPermissions,
  UserOrganizationPermissions,
  type PermissionEnum,
} from '@monorepo/ba-platform/permissions';
import { AuthProvider } from '@monorepo/react/betterangels-admin';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';

import { AppLayout } from '../Layout/AppLayout';
import { PermissionGuard } from './PermissionGuard';

/**
 * ``PermissionGuard`` reads permissions off the active organization, which
 * arrive with the user query -- so it reads "not known yet" as "denied" and
 * redirects. What stops that is ``AuthProvider``: it renders nothing until the
 * query has both settled *and* produced a user, and `/teams` is covered by it
 * because ``routeAccess`` has no entry for that path and ``getRouteAccess``
 * falls through ``startsWith`` to ``'/': 'safe'``.
 *
 * Both halves matter. ``isLoading`` alone is not enough: ``UserProvider`` sets
 * ``user`` in an effect, so there is one commit where the query has settled and
 * ``user`` is still undefined.
 */

type OrganizationFixture = {
  __typename: 'OrganizationType';
  id: string;
  name: string;
  permissions: PermissionEnum[];
};

const DEFAULT_ORGANIZATION: OrganizationFixture = {
  __typename: 'OrganizationType',
  id: 'org-1',
  name: 'Org One',
  permissions: [
    TeamPermissions.View,
    UserOrganizationPermissions.AccessOrgPortal,
  ],
};

const USER_RESULT = {
  data: {
    currentUser: {
      __typename: 'UserType',
      id: 'user-1',
      username: 'someone',
      firstName: 'Some',
      lastName: 'One',
      email: 'someone@example.com',
      organizations: [DEFAULT_ORGANIZATION],
    },
  },
};

/** A client whose only operation stays in flight until ``resolve`` is called. */
function createDeferredClient(
  organizations: readonly OrganizationFixture[] = [DEFAULT_ORGANIZATION],
) {
  let emit: (() => void) | undefined;

  const link = new ApolloLink(
    () =>
      new Observable((observer) => {
        emit = () => {
          observer.next({
            data: {
              currentUser: {
                ...USER_RESULT.data.currentUser,
                organizations: organizations.map((organization) => ({
                  ...organization,
                  permissions: [...organization.permissions],
                })),
              },
            },
          } as never);
          observer.complete();
        };
      }),
  );

  return {
    client: new ApolloClient({ link, cache: new InMemoryCache() }),
    resolve: () => emit?.(),
  };
}

function renderAtTeams(
  required: TeamPermissions = TeamPermissions.View,
  organizations?: readonly OrganizationFixture[],
) {
  const { client, resolve } = createDeferredClient(organizations);

  render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={['/teams']}>
        <UserProvider>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<AppLayout />}>
                <Route path="/" element={<div>home stand-in</div>} />
                <Route
                  path="/teams"
                  element={
                    <PermissionGuard permission={required}>
                      <div>teams stand-in</div>
                    </PermissionGuard>
                  }
                />
              </Route>
            </Routes>
          </AuthProvider>
        </UserProvider>
      </MemoryRouter>
    </ApolloProvider>,
  );

  return { resolve };
}

describe('permission-gated routes', () => {
  beforeEach(() => clearActiveOrgId());

  it('are not rendered, or redirected, until the user is known', async () => {
    const { resolve } = renderAtTeams();

    expect(screen.queryByText('teams stand-in')).toBeNull();
    expect(screen.queryByText('home stand-in')).toBeNull();

    resolve();

    // The route that was asked for, not whichever one Home would forward to.
    await waitFor(() =>
      expect(screen.getByText('teams stand-in')).toBeTruthy(),
    );
    expect(screen.queryByText('home stand-in')).toBeNull();
  });

  it('redirects to the home route when the permission is missing', async () => {
    const { resolve } = renderAtTeams(TeamPermissions.Change);

    resolve();

    // Denied is a redirect, not a blank shell: the guard must not render
    // nothing once the organization is known.
    await waitFor(() => expect(screen.getByText('home stand-in')).toBeTruthy());
    expect(screen.queryByText('teams stand-in')).toBeNull();
  });

  it('blocks the portal without the app-entry permission', async () => {
    const { resolve } = renderAtTeams(TeamPermissions.View, [
      { ...DEFAULT_ORGANIZATION, permissions: [TeamPermissions.View] },
    ]);

    resolve();

    await waitFor(() =>
      expect(
        screen.getByText(
          'You do not have access to the organization management portal.',
        ),
      ).toBeTruthy(),
    );
    expect(screen.queryByText('teams stand-in')).toBeNull();
  });

  it('offers a switch to an organization that has portal access', async () => {
    const portalOrg: OrganizationFixture = {
      ...DEFAULT_ORGANIZATION,
      id: 'org-2',
      name: 'Org Two',
    };
    const { resolve } = renderAtTeams(TeamPermissions.View, [
      { ...DEFAULT_ORGANIZATION, permissions: [TeamPermissions.View] },
      portalOrg,
    ]);

    resolve();

    expect(screen.queryByText('teams stand-in')).toBeNull();

    // Re-query and click inside waitFor: the user state can still be
    // committing after the button first appears, replacing the DOM node.
    await waitFor(() => {
      screen.getByRole('button', { name: 'Switch to Org Two' }).click();
      expect(getActiveOrgId()).toBe('org-2');
    });
    await waitFor(() =>
      expect(screen.getByText('teams stand-in')).toBeTruthy(),
    );
  });
});
