import {
  act,
  render,
  renderHook,
  waitFor,
} from '@testing-library/react-native';
import { createStore, Provider } from 'jotai';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useUserTeamPreference } from './useUserTeamPreference';

const mocks = vi.hoisted(() => ({
  organizationId: 'org-1' as string | null,
  userId: 'user-1',
  reads: [] as string[],
}));

const { stores } = vi.hoisted(() => ({
  stores: new Map<string, Map<string, string>>(),
}));

vi.mock('react-native-mmkv', () => ({
  MMKV: vi.fn(),
  createMMKV: vi.fn((config: { id: string }) => {
    if (!stores.has(config.id)) stores.set(config.id, new Map());
    const backing = stores.get(config.id);
    if (!backing) throw new Error('Expected an initialized MMKV mock');

    return {
      getAllKeys: () => [...backing.keys()],
      getString: (key: string) => {
        mocks.reads.push(key);
        return backing.get(key);
      },
      set: (key: string, value: string) => backing.set(key, value),
      remove: (key: string) => backing.delete(key),
    };
  }),
}));

vi.mock('../../../hooks', () => ({
  useUser: () => ({ user: { id: mocks.userId } }),
  useActiveOrgId: () => mocks.organizationId,
}));

const PREFERENCES_KEY = 'user_preferences';

function storageId() {
  return `user:${mocks.userId}`;
}

function renderPreference(organizationId: string | null = 'org-1') {
  const store = createStore();

  return renderHook(
    (orgId: string | null) => {
      mocks.organizationId = orgId;
      return useUserTeamPreference();
    },
    {
      initialProps: organizationId,
      wrapper: ({ children }: { children?: ReactNode }) => (
        <Provider store={store}>{children}</Provider>
      ),
    },
  );
}

function storedPreferences() {
  const raw = stores.get(storageId())?.get(PREFERENCES_KEY);

  return raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined;
}

function seedPreferences(value: Record<string, unknown>) {
  const id = storageId();
  if (!stores.has(id)) stores.set(id, new Map());
  stores.get(id)?.set(PREFERENCES_KEY, JSON.stringify(value));
}

beforeEach(() => {
  // The preferences atom keeps its storage adapter for the life of the suite,
  // so clear the backing maps rather than replacing them.
  for (const backing of stores.values()) backing.clear();
  mocks.reads.length = 0;
  mocks.organizationId = 'org-1';
  mocks.userId = 'user-1';
});

it('hydrates the saved team before the first render', async () => {
  mocks.userId = 'user-first-render';
  mocks.organizationId = 'org-first-render';
  seedPreferences({
    teamIdsByOrganization: { 'org-first-render': 'team-a' },
    location: null,
  });

  const seen: (string | null)[] = [];

  function Probe() {
    const [teamId] = useUserTeamPreference();
    seen.push(teamId);
    return null;
  }

  await render(
    <Provider store={createStore()}>
      <Probe />
    </Provider>,
  );

  expect(seen[0]).toBe('team-a');
});

it('keeps a separate default team for each organization', async () => {
  const { result, rerender } = await renderPreference('org-1');

  await act(async () => {
    result.current[1]('team-a');
  });
  expect(result.current[0]).toBe('team-a');

  await rerender('org-2');
  expect(result.current[0]).toBeNull();

  await act(async () => {
    result.current[1]('team-b');
  });
  expect(result.current[0]).toBe('team-b');
  expect(storedPreferences()?.teamIdsByOrganization).toEqual({
    'org-1': 'team-a',
    'org-2': 'team-b',
  });

  await rerender('org-1');
  expect(result.current[0]).toBe('team-a');
});

it('restores a saved team for its organization after a remount', async () => {
  const first = await renderPreference('org-1');

  await act(async () => {
    first.result.current[1]('team-a');
  });
  await first.unmount();

  const second = await renderPreference('org-1');

  await waitFor(() => expect(second.result.current[0]).toBe('team-a'));
});

it('ignores the legacy user-scoped team preference', async () => {
  seedPreferences({ teamId: 'legacy-team', location: null });

  const { result } = await renderPreference('org-1');

  await waitFor(() => expect(mocks.reads).toContain(PREFERENCES_KEY));

  expect(result.current[0]).toBeNull();
});

it('stores a new default when the stored state predates the org map', async () => {
  seedPreferences({ teamId: 'legacy-team', location: null });

  const { result } = await renderPreference('org-1');

  await waitFor(() => expect(mocks.reads).toContain(PREFERENCES_KEY));

  await act(async () => {
    result.current[1]('team-a');
  });

  expect(storedPreferences()?.teamIdsByOrganization).toEqual({
    'org-1': 'team-a',
  });
});

it('exposes no team and ignores writes without an active organization', async () => {
  const { result } = await renderPreference(null);

  expect(result.current[0]).toBeNull();

  await act(async () => {
    result.current[1]('team-a');
  });

  expect(storedPreferences()).toBeUndefined();
});
