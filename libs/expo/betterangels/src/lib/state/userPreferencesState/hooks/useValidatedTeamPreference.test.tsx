import { renderHook } from '@testing-library/react-native';
import { beforeEach, expect, it, vi } from 'vitest';

import { useValidatedTeamPreference } from './useValidatedTeamPreference';

const mocks = vi.hoisted(() => ({
  savedTeamId: null as string | null,
  teams: [] as { id: string; isActive?: boolean }[],
  loading: false,
  isIdle: false,
  error: undefined as Error | undefined,
  skip: false,
}));

vi.mock('./useUserTeamPreference', () => ({
  useUserTeamPreference: () => [mocks.savedTeamId],
}));

vi.mock('../../../hooks', () => ({
  useOrgTeams: (options: { skip?: boolean } = {}) => {
    mocks.skip = options.skip ?? false;

    return {
      teams: mocks.teams,
      loading: mocks.loading,
      isIdle: mocks.isIdle,
      error: mocks.error,
    };
  },
}));

function renderPreference() {
  return renderHook(() => useValidatedTeamPreference());
}

beforeEach(() => {
  mocks.savedTeamId = null;
  mocks.teams = [];
  mocks.loading = false;
  mocks.isIdle = false;
  mocks.error = undefined;
  mocks.skip = false;
});

it('returns the saved team when the resolved organization owns it', async () => {
  mocks.savedTeamId = 'team-1';
  mocks.teams = [{ id: 'team-1' }];

  const { result } = await renderPreference();

  expect(mocks.skip).toBe(false);
  expect(result.current).toEqual({ teamId: 'team-1', isResolved: true });
});

it('accepts an inactive team from the organization', async () => {
  mocks.savedTeamId = 'team-1';
  mocks.teams = [{ id: 'team-1', isActive: false }];

  const { result } = await renderPreference();

  expect(result.current).toEqual({ teamId: 'team-1', isResolved: true });
});

it('drops a saved team that is no longer in the organization', async () => {
  mocks.savedTeamId = 'team-deleted';
  mocks.teams = [{ id: 'team-1' }];

  const { result } = await renderPreference();

  expect(result.current).toEqual({ teamId: null, isResolved: true });
});

it('resolves with no team when none was saved, without asking for teams', async () => {
  const { result } = await renderPreference();

  expect(mocks.skip).toBe(true);
  expect(result.current).toEqual({ teamId: null, isResolved: true });
});

it('is unresolved while the team list is loading', async () => {
  mocks.savedTeamId = 'team-1';
  mocks.teams = [{ id: 'team-1' }];
  mocks.loading = true;

  const { result } = await renderPreference();

  expect(result.current).toEqual({ teamId: null, isResolved: false });
});

it('is unresolved when the team list failed', async () => {
  mocks.savedTeamId = 'team-1';
  mocks.teams = [{ id: 'team-1' }];
  mocks.error = new Error('Could not load teams');

  const { result } = await renderPreference();

  expect(result.current).toEqual({ teamId: null, isResolved: false });
});

it('is unresolved without an active organization', async () => {
  mocks.savedTeamId = 'team-1';
  mocks.teams = [{ id: 'team-1' }];
  mocks.isIdle = true;

  const { result } = await renderPreference();

  expect(result.current).toEqual({ teamId: null, isResolved: false });
});
