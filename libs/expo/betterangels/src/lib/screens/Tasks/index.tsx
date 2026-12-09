import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { SearchBar } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TaskType, toTaskFilter } from '../../apollo';
import {
  AnalyticsEvent,
  TaskAccessSource,
  captureAnalytics,
} from '../../analytics';
import { useUser } from '../../hooks';
import { useHmisClients } from '../../hmisDirect/hooks';
import { useUserTeamPreference } from '../../state';
import { pagePaddingHorizontal } from '../../static';
import {
  ModelFilters,
  SortButton,
  TModelFilters,
  TSortDirection,
  TaskCard,
  TaskCardHmis,
  TaskList,
  TaskListHeader,
  toModelFilterValues,
} from '../../ui-components';
import { getInitialTaskFilters } from './getInitialTaskFilters';
import { getTaskOrder } from './getTaskOrder';

type TProps = {
  /** Route the task screen returns to after delete. */
  arrivedFrom?: string;
};

export default function Tasks({ arrivedFrom = '/tasks' }: TProps) {
  const { user } = useUser();
  const [teamPreference] = useUserTeamPreference();
  const [search, setSearch] = useState('');
  const [currentFilters, setCurrentFilters] = useState<TModelFilters>(
    getInitialTaskFilters({ teamId: teamPreference }),
  );
  const [filtersKey, setFiltersKey] = useState(0); // used to trigger remount
  const [sortDirection, setSortDirection] =
    useState<TSortDirection>('newestFirst');
  const [tasks, setTasks] = useState<TaskType[]>([]);
  const hmisClientIds = useMemo(
    () =>
      tasks.map((task) => task.clientHmisId).filter((id): id is string => !!id),
    [tasks],
  );
  const hmisClientsById = useHmisClients(hmisClientIds);

  const taskOrder = useMemo(() => getTaskOrder(sortDirection), [sortDirection]);

  const toggleSortDirection = useCallback(() => {
    setSortDirection((prev) =>
      prev === 'newestFirst' ? 'oldestFirst' : 'newestFirst',
    );
  }, []);

  const handleTaskPress = useCallback(
    (task: TaskType) => {
      captureAnalytics(AnalyticsEvent.TaskViewed, {
        source: TaskAccessSource.TasksScreen,
      });

      router.navigate({
        pathname: `/task/${task.id}`,
        params: { arrivedFrom },
      });
    },
    [arrivedFrom],
  );

  // Only a BetterAngels task carries a client row to open. A task about an
  // HMIS client names it by Clarity id and shows no client here.
  const handleClientPress = useCallback(
    (clientProfileId: string) => {
      router.navigate({
        pathname: `/client/${clientProfileId}`,
        params: { arrivedFrom },
      });
    },
    [arrivedFrom],
  );

  const renderTaskItem = useCallback(
    (task: TaskType) =>
      task.clientHmisId ? (
        <TaskCardHmis
          task={task}
          client={
            task.clientHmisId
              ? hmisClientsById.get(task.clientHmisId)
              : undefined
          }
          onPress={handleTaskPress}
          onClientPress={handleClientPress}
        />
      ) : (
        <TaskCard
          task={task}
          onPress={handleTaskPress}
          onClientPress={handleClientPress}
        />
      ),
    [handleTaskPress, handleClientPress, hmisClientsById],
  );

  function onFilterChange(selectedFilters: TModelFilters) {
    setCurrentFilters(selectedFilters);
  }

  function onFilterReset() {
    setSearch('');
    setCurrentFilters(getInitialTaskFilters({ teamId: teamPreference }));
    setFiltersKey((k) => k + 1); // inc key to trigger remount
  }

  const serverFilters = toTaskFilter({
    search,
    ...toModelFilterValues(currentFilters),
  });

  return (
    <View style={styles.container} testID="tasks-screen">
      <SearchBar
        style={styles.searchRow}
        value={search}
        placeholder="Search tasks"
        onChange={(text) => setSearch(text)}
        onClear={() => setSearch('')}
        actionSlotRight={{
          label: 'Reset',
          accessibilityHint: 'reset search and filters',
          onPress: onFilterReset,
        }}
      />

      <ModelFilters
        key={filtersKey}
        selected={currentFilters}
        onChange={onFilterChange}
        style={styles.filters}
        filters={[
          // A task about an HMIS client names it by Clarity id, so there is no
          // local client list to filter it by; the BetterAngels list stays.
          ...(user?.isHmisUser ? [] : (['clientProfiles'] as const)),
          'teamIds',
          'taskStatus',
          'authors',
          'assignees',
          'organizations',
        ]}
      />

      <TaskList
        filters={serverFilters}
        onItemsChange={setTasks}
        order={taskOrder}
        renderItem={renderTaskItem}
        renderHeader={(visible, total) => (
          <TaskListHeader
            style={styles.listHeader}
            visibleTasks={visible}
            totalTasks={total ?? 0}
            actionItem={
              (total ?? 0) > 1 ? (
                <SortButton
                  direction={sortDirection}
                  onPress={toggleSortDirection}
                />
              ) : null
            }
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
    paddingTop: Spacings.md,
    paddingHorizontal: pagePaddingHorizontal,
  },
  searchRow: {
    marginBottom: Spacings.xs,
  },
  filters: {
    marginBottom: Spacings.sm,
  },
  listHeader: {
    marginBottom: Spacings.xs,
  },
  resultsHeader: {
    marginVertical: Spacings.sm,
    ...FontSizes.md,
  },
});
