import { TaskStatusEnum } from '../apollo';
import {
  formTaskFields,
  hasContentChanges,
  hasStatusChange,
  queryTaskFields,
} from './taskChanges';

const base = formTaskFields({
  summary: 'Call the client',
  description: '',
  status: TaskStatusEnum.ToDo,
  teamId: null,
  assigneeId: null,
});

it('normalises a form task, reading a cleared select as null', () => {
  expect(
    formTaskFields({
      summary: null,
      description: null,
      status: null,
      teamId: '',
      assigneeId: '',
    }),
  ).toEqual({
    summary: '',
    description: '',
    status: TaskStatusEnum.ToDo,
    teamId: null,
    assigneeId: null,
  });
});

it('reads a persisted task, flattening team and assignee to ids', () => {
  expect(
    queryTaskFields({
      summary: 'Call the client',
      description: 'x',
      status: TaskStatusEnum.Completed,
      team: { id: 'team-1' },
      assignee: { id: 'member-1' },
    }),
  ).toEqual({
    summary: 'Call the client',
    description: 'x',
    status: TaskStatusEnum.Completed,
    teamId: 'team-1',
    assigneeId: 'member-1',
  });
});

it('counts a field other than the status as content', () => {
  expect(hasContentChanges(base, base)).toBe(false);
  expect(
    hasContentChanges({ ...base, status: TaskStatusEnum.Completed }, base),
  ).toBe(false);
  expect(hasContentChanges({ ...base, summary: 'Other' }, base)).toBe(true);
  expect(hasContentChanges({ ...base, teamId: 'team-1' }, base)).toBe(true);
});

it('counts a status change regardless of the content', () => {
  expect(hasStatusChange(base, base)).toBe(false);
  expect(
    hasStatusChange({ ...base, status: TaskStatusEnum.Completed }, base),
  ).toBe(true);
});
