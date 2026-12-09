import { useMutation } from '@apollo/client/react';
import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  IconButton,
  SearchBar,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  THmisClientProfile,
  TaskStatusEnum,
  TaskType,
  toTaskFilter,
} from '../../../../apollo';
import { useActiveOrgId, useSnackbar } from '../../../../hooks';
import { useModalScreen } from '../../../../providers';
import {
  enumDisplayTaskStatus,
  pagePaddingHorizontal,
} from '../../../../static';
import {
  ModelFilters,
  TaskCard,
  TaskForm,
  TaskList,
  TModelFilters,
  toModelFilterValues,
} from '../../../../ui-components';
import { TaskFormData } from '../../../../ui-components/NoteTasks';
import { CreateTaskDocument } from '../../../../ui-components/TaskForm/__generated__/createTask.generated';
import { TasksDocument } from '../../../../ui-components/TaskList/__generated__/Tasks.generated';

function getInitialTaskFilters(): TModelFilters {
  return {
    taskStatus: [
      { id: TaskStatusEnum.ToDo, label: enumDisplayTaskStatus.TO_DO },
      {
        id: TaskStatusEnum.InProgress,
        label: enumDisplayTaskStatus.IN_PROGRESS,
      },
    ],
  };
}

type TProps = {
  client: THmisClientProfile | undefined;
};

export function ClientTasksViewHmis(props: TProps) {
  const { client } = props;

  const [search, setSearch] = useState('');
  const [createTask] = useMutation(CreateTaskDocument);
  const { showSnackbar } = useSnackbar();
  const { showModalScreen } = useModalScreen();
  const activeOrgId = useActiveOrgId();

  const [filtersKey, setFiltersKey] = useState(0);
  const [currentFilters, setCurrentFilters] = useState<TModelFilters>(
    getInitialTaskFilters(),
  );

  function onFilterChange(selectedFilters: TModelFilters) {
    setCurrentFilters(selectedFilters);
  }

  function onFilterReset() {
    const initial = getInitialTaskFilters();

    setSearch('');
    setCurrentFilters(initial);
    setFiltersKey((k) => k + 1);
  }

  const onSubmit = async (task: TaskFormData, closeForm: () => void) => {
    if (!client?.hmisId || !activeOrgId) return;
    try {
      await createTask({
        variables: {
          data: {
            summary: task.summary ?? '',
            description: task.description,
            status: task.status,
            teamId: task.teamId ?? undefined,
            clientHmisId: client.hmisId,
            organizationId: activeOrgId,
          },
        },
        refetchQueries: [TasksDocument],
        awaitRefetchQueries: true,
      });

      closeForm();
    } catch (taskError) {
      showSnackbar({
        message: 'Error creating a task.',
        type: 'error',
      });
      // GraphQL errors can echo client and note ids; log the failure, not the
      // payload.
      console.error('[ClientTasksViewHmis] createTask failed', {
        name: taskError instanceof Error ? taskError.name : 'unknown',
      });
    }
  };

  const handleTaskPress = useCallback((task: TaskType) => {
    router.navigate({
      pathname: `/task/${task.id}`,
    });
  }, []);

  const renderTaskItem = useCallback(
    (task: TaskType) => (
      <TaskCard task={task} onPress={handleTaskPress} variant="withoutClient" />
    ),
    [handleTaskPress],
  );

  function renderListHeaderText(visible: number, total: number | undefined) {
    return (
      <View style={styles.listHeader}>
        <TextRegular size="sm">
          Displaying {visible} of {total} tasks
        </TextRegular>

        <IconButton
          variant="secondary"
          borderColor={Colors.WHITE}
          accessibilityLabel="open Task form"
          accessibilityHint="opens Task form"
          onPress={openTaskForm}
        >
          <PlusIcon />
        </IconButton>
      </View>
    );
  }

  if (!client?.id) {
    throw new Error('Something went wrong. Please try again.');
  }

  // Task reads are organization-scoped. Without an active organization the
  // query would be unscoped, so render an idle state instead of mounting it.
  if (!activeOrgId) {
    return (
      <View style={styles.container}>
        <TextRegular size="sm">
          Select an HMIS organization to view its tasks.
        </TextRegular>
      </View>
    );
  }

  function openTaskForm() {
    showModalScreen({
      presentation: 'fullScreenModal',
      renderContent: ({ close }) => (
        <TaskForm onCancel={close} onSubmit={(task) => onSubmit(task, close)} />
      ),
      title: 'Follow-Up Task',
    });
  }

  const serverFilters = toTaskFilter({
    search,
    ...toModelFilterValues(currentFilters),
    clientHmisIds: client.hmisId ? [client.hmisId] : undefined,
    // HMIS tasks belong to the active HMIS organization; the organization is
    // switched globally, not inside this client's task filters.
    organizations: activeOrgId ? [activeOrgId] : undefined,
  });

  return (
    <View style={styles.container}>
      <SearchBar
        value={search}
        placeholder="Search tasks"
        onChange={(text) => setSearch(text)}
        onClear={() => setSearch('')}
        style={{ marginBottom: Spacings.xs }}
        actionSlotRight={{
          label: 'Reset',
          accessibilityHint: 'reset search and filters',
          onPress: onFilterReset,
        }}
      />

      <ModelFilters
        style={styles.filters}
        key={filtersKey}
        selected={currentFilters}
        onChange={onFilterChange}
        filters={['teamIds', 'taskStatus', 'authors']}
      />

      <TaskList
        filters={serverFilters}
        renderItem={renderTaskItem}
        renderHeader={renderListHeaderText}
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
  listHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacings.xs,
  },
  filters: {
    marginBottom: Spacings.sm,
  },
});
