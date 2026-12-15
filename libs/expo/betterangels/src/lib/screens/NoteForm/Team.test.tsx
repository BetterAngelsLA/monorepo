import { render } from '@testing-library/react-native';
import { beforeEach, expect, it, vi } from 'vitest';

import Team from './Team';

type TPickerProps = {
  items: { value: string; displayValue: string }[];
  selectedValue?: string;
};

const mocks = vi.hoisted(() => ({
  teams: [] as { id: string; name: string; isActive: boolean }[],
  picker: undefined as TPickerProps | undefined,
}));

vi.mock('../../hooks', () => ({
  useOrgTeams: () => ({ teams: mocks.teams }),
}));

vi.mock('@monorepo/ba-platform', () => ({
  formatTeamDisplayName: (team: { name: string }) => team.name,
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Picker: (props: TPickerProps) => {
    mocks.picker = props;
    return null;
  },
}));

beforeEach(() => {
  mocks.teams = [];
  mocks.picker = undefined;
});

it('keeps an inactive selected team in the picker', async () => {
  mocks.teams = [
    { id: 'team-inactive', name: 'Inactive', isActive: false },
    { id: 'team-active', name: 'Active', isActive: true },
  ];

  await render(<Team teamId="team-inactive" onTeamChange={vi.fn()} />);

  expect(mocks.picker?.items).toEqual([
    { value: 'team-inactive', displayValue: 'Inactive' },
    { value: 'team-active', displayValue: 'Active' },
  ]);
});

it('includes a selected team that arrives after mount', async () => {
  mocks.teams = [{ id: 'team-inactive', name: 'Inactive', isActive: false }];

  const view = await render(<Team teamId={undefined} onTeamChange={vi.fn()} />);
  expect(mocks.picker?.items).toEqual([]);

  await view.rerender(<Team teamId="team-inactive" onTeamChange={vi.fn()} />);

  expect(mocks.picker?.items).toEqual([
    { value: 'team-inactive', displayValue: 'Inactive' },
  ]);
});
