import { toNonEmptyStringOrUndefined } from '@monorepo/expo/shared/utils';
import {
  IdFilterLookup,
  TaskFilter,
  TaskStatusEnum,
} from '@monorepo/ba-platform/types';
import { toEnumArray } from './toEnumArray';

function pruneFilter<T extends Record<string, unknown>>(filter: T): Partial<T> {
  const pruned: Partial<T> = {};

  const keys = Object.keys(filter) as Array<keyof T>;

  for (const key of keys) {
    const value = filter[key];

    if (value === undefined) {
      continue;
    }

    if (Array.isArray(value) && value.length === 0) {
      continue;
    }

    // Keep null explicitly
    pruned[key] = value;
  }

  return pruned;
}

type TProps = {
  search?: string;
  authors?: string[];
  assignees?: string[];
  organizations?: string[];
  teamIds?: string[];
  taskStatus?: string[];
  clientProfiles?: string[];
  /**
   * Clarity client ids. A task about an HMIS client carries the id itself, so
   * these match the task directly rather than through a local client row.
   */
  clientHmisIds?: string[];
  hmisNoteHmisId?: string;
  note?: IdFilterLookup;
  clientProfileLookup?: IdFilterLookup;
  createdBy?: string;
};

export function toTaskFilter(props: TProps): TaskFilter {
  const {
    search,
    authors,
    assignees,
    organizations,
    clientProfiles,
    clientHmisIds,
    teamIds,
    taskStatus,
    hmisNoteHmisId,
    note,
    clientProfileLookup,
    createdBy,
  } = props;

  const allFilters: TaskFilter = {
    search: toNonEmptyStringOrUndefined(search),
    authors,
    assignees,
    organizations,
    clientProfiles,
    clientHmisIds,
    hmisNoteHmisId,
    note,
    clientProfileLookup,
    createdBy: toNonEmptyStringOrUndefined(createdBy),
    teamIds,
    status: toEnumArray<TaskStatusEnum>(TaskStatusEnum, taskStatus),
  };

  return pruneFilter(allFilters);
}
