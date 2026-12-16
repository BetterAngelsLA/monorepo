import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { ActiveOrgProvider } from '@monorepo/ba-platform';
import { TeamPermissions } from '@monorepo/ba-platform/permissions';
import { Alert } from '@monorepo/react/components';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TeamsPage } from './TeamsPage';

const ORG = {
  id: 'org-1',
  name: 'Test Org',
  permissions: [
    TeamPermissions.View,
    TeamPermissions.Add,
    TeamPermissions.Change,
    TeamPermissions.Delete,
  ],
};

/** A worker who may only view teams (e.g. a role-backed caseworker). */
const VIEW_ONLY_ORG = {
  id: 'org-1',
  name: 'Test Org',
  permissions: [TeamPermissions.View],
};

/** A holder with no Change grant, so Deactivate is not an available fallback. */
const DELETE_ONLY_ORG = {
  id: 'org-1',
  name: 'Test Org',
  permissions: [TeamPermissions.View, TeamPermissions.Delete],
};

const TEAM = {
  __typename: 'TeamType',
  id: 'team-1',
  name: 'Drop-in Center',
  isActive: true,
  isInUse: false,
  createdAt: '2026-01-01T00:00:00+00:00',
};

const TEAM_IN_USE = {
  ...TEAM,
  id: 'team-2',
  name: 'Held Team',
  isInUse: true,
};

const DELETE_REFUSAL =
  'Cannot delete "Drop-in Center": it is used by 12 notes and 3 tasks. ' +
  'Deactivate it instead — an inactive team is hidden in the app but keeps its history.';

/** Answers by operation name, and records the variables each was issued with. */
function createClient(team: typeof TEAM = TEAM) {
  const variablesByOperation: Record<string, Record<string, unknown>> = {};
  const operationCounts: Record<string, number> = {};

  const link = new ApolloLink((operation) => {
    variablesByOperation[operation.operationName] = operation.variables;
    operationCounts[operation.operationName] =
      (operationCounts[operation.operationName] ?? 0) + 1;

    const data =
      operation.operationName === 'DeleteTeam'
        ? {
            deleteTeam: {
              __typename: 'OperationInfo',
              messages: [
                {
                  __typename: 'OperationMessage',
                  kind: 'VALIDATION',
                  field: null,
                  message: DELETE_REFUSAL,
                },
              ],
            },
          }
        : operation.operationName === 'UpdateTeam'
          ? {
              updateTeam: {
                __typename: 'TeamType',
                ...team,
                isActive: false,
              },
            }
          : {
              teams: {
                __typename: 'TeamTypeOffsetPaginated',
                totalCount: 1,
                results: [team],
              },
            };

    return new Observable((observer) => {
      observer.next({ data } as never);
      observer.complete();
    });
  });

  return {
    variablesByOperation,
    operationCounts,
    client: new ApolloClient({ link, cache: new InMemoryCache() }),
  };
}

function renderPage(org = ORG, team = TEAM) {
  const { client, variablesByOperation, operationCounts } = createClient(team);

  render(
    <ApolloProvider client={client}>
      <ActiveOrgProvider organizations={[org]}>
        <>
          <TeamsPage />
          <Alert />
        </>
      </ActiveOrgProvider>
    </ApolloProvider>,
  );

  return { variablesByOperation, operationCounts };
}

describe('TeamsPage', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks for every team, since it searches and sorts client-side', async () => {
    const { variablesByOperation } = renderPage();

    await waitFor(() =>
      expect(variablesByOperation['AdminTeams']).toBeTruthy(),
    );

    const pagination = variablesByOperation['AdminTeams']['pagination'] as {
      limit?: number;
    };

    expect(pagination?.limit).toBeGreaterThan(100);
  });

  it('passes the active organization id as the teams filter', async () => {
    const { variablesByOperation } = renderPage();

    await waitFor(() =>
      expect(variablesByOperation['AdminTeams']).toBeTruthy(),
    );

    const filters = variablesByOperation['AdminTeams']['filters'] as {
      organizationId?: string;
    };
    expect(filters?.organizationId).toBe(ORG.id);
  });

  it('hides edit/delete actions from a view-only holder', async () => {
    renderPage(VIEW_ONLY_ORG);

    await waitFor(() =>
      expect(screen.getAllByText(TEAM.name).length).toBeGreaterThan(0),
    );

    // No Add button and no per-row actions menu for a view-only viewer.
    expect(
      screen.queryByRole('button', { name: 'Add Team' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: `Actions for ${TEAM.name}` }),
    ).toBeNull();
  });

  it('offers Deactivate instead of Delete for a team that is in use', async () => {
    const { variablesByOperation } = renderPage(ORG, TEAM_IN_USE);

    await waitFor(() =>
      expect(
        screen.getAllByText(TEAM_IN_USE.name).length,
      ).toBeGreaterThan(0),
    );

    fireEvent.click(
      screen.getAllByRole('button', {
        name: `Actions for ${TEAM_IN_USE.name}`,
      })[0],
    );

    expect(
      screen.queryByRole('button', { name: 'Delete' }),
    ).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Deactivate' })[0]);

    await waitFor(() =>
      expect(screen.getByText(/deactivated\. Its notes and tasks keep it\./)).toBeTruthy(),
    );
    expect(variablesByOperation['UpdateTeam']).toEqual({
      data: { id: TEAM_IN_USE.id, isActive: false },
    });
  });

  it('does not send two deactivate mutations on a rapid double click', async () => {
    const { operationCounts } = renderPage(ORG, TEAM_IN_USE);

    await waitFor(() =>
      expect(
        screen.getAllByText(TEAM_IN_USE.name).length,
      ).toBeGreaterThan(0),
    );

    fireEvent.click(
      screen.getAllByRole('button', {
        name: `Actions for ${TEAM_IN_USE.name}`,
      })[0],
    );
    const deactivateButton = screen.getAllByRole('button', {
      name: 'Deactivate',
    })[0];
    fireEvent.click(deactivateButton);
    fireEvent.click(deactivateButton);

    await waitFor(() =>
      expect(screen.getByText(/deactivated\. Its notes and tasks keep it\./)).toBeTruthy(),
    );
    expect(operationCounts['UpdateTeam']).toBe(1);
  });

  it('keeps Delete reachable for a delete-only holder on an in-use team', async () => {
    const { variablesByOperation } = renderPage(DELETE_ONLY_ORG, TEAM_IN_USE);

    await waitFor(() =>
      expect(screen.getAllByText(TEAM_IN_USE.name).length).toBeGreaterThan(0),
    );

    fireEvent.click(
      screen.getAllByRole('button', {
        name: `Actions for ${TEAM_IN_USE.name}`,
      })[0],
    );

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);

    await waitFor(() => expect(screen.getByText(DELETE_REFUSAL)).toBeTruthy());
    expect(variablesByOperation['DeleteTeam']).toEqual({
      data: { id: TEAM_IN_USE.id },
    });
  });

  it('shows the reason a delete was refused', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(TEAM.name).length).toBeGreaterThan(0),
    );

    fireEvent.click(
      screen.getAllByRole('button', { name: `Actions for ${TEAM.name}` })[0],
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);

    await waitFor(() => expect(screen.getByText(DELETE_REFUSAL)).toBeTruthy());
  });
});
