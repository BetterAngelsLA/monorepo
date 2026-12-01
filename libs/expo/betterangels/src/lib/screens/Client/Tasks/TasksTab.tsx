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
import { TaskStatusEnum, TaskType, toTaskFilter } from '../../../apollo';
import {
  AnalyticsEvent,
  FormMode,
  TaskAccessSource,
  TaskCreationSource,
  TaskPersistence,
  captureAnalytics,
} from '../../../analytics';
import { createFlowId } from '../../../analytics/flowId';
import { useActiveOrgId, useSnackbar } from '../../../hooks';
import { useModalScreen } from '../../../providers';
import { useUserTeamPreference } from '../../../state';
import { enumDisplayTaskStatus, pagePaddingHorizontal } from '../../../static';
import {
  ModelFilters,
  TModelFilters,
  TaskCard,
  TaskForm,
  TaskList,
  toModelFilterValues,
} from '../../../ui-components';
import { TaskFormData } from '../../../ui-components/TaskForm/TaskForm';
import { CreateTaskDocument } from '../../../ui-components/TaskForm/__generated__/createTask.generated';
import { TasksDocument } from '../../../ui-components/TaskList/__generated__/Tasks.generated';
import { ClientProfileQuery } from '../__generated__/Client.generated';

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
  client: ClientProfileQuery | undefined;
};

export function TasksTab(props: TProps) {
  const { client } = props;

  const [search, setSearch] = useState('');

  const [createTask] = useMutation(CreateTaskDocument);
  const { showSnackbar } = useSnackbar();
  const { showModalScreen } = useModalScreen();
  const [teamPreference] = useUserTeamPreference();
  const activeOrgId = useActiveOrgId();

  const [filtersKey, setFiltersKey] = useState(0); // used to trigger remount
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
    setFiltersKey((k) => k + 1); // inc key to trigger remount
  }

  const onSubmit = async (
    task: TaskFormData,
    closeForm: () => void,
    flowId: string,
  ) => {
    if (!client?.clientProfile.id || !activeOrgId) return;
    try {
      const result = await createTask({
        variables: {
          data: {
            summary: task.summary ?? '',
            description: task.description,
            status: task.status,
            teamId: task.teamId ?? undefined,
            clientProfile: client.clientProfile.id,
            organizationId: activeOrgId,
          },
        },
        refetchQueries: [TasksDocument],
        awaitRefetchQueries: true,
      });

      const createdTask = result.data?.createTask;

      if (createdTask?.__typename === 'OperationInfo') {
        /**
         * A refusal is not a created task, and it is not the worker's fault:
         * keep the form open with what they typed, and surface the only reason
         * the server gave. Closing it here used to discard the task silently.
         */
        const reason = createdTask.messages
          ?.map((message) => message.message)
          .join('; ');

        showSnackbar({
          message: reason || 'Could not create the task. Please try again.',
          type: 'error',
        });

        return;
      }

      // The positive check: an absent payload is not a created task.
      if (createdTask?.__typename === 'TaskType') {
        captureAnalytics(AnalyticsEvent.TaskCreated, {
          source: TaskCreationSource.ClientProfileTasksTab,
          flow_id: flowId,
          persistence: TaskPersistence.Live,
        });
      }

      closeForm();
    } catch (e) {
      showSnackbar({
        message: 'Error creating a task.',
        type: 'error',
      });
      console.error(e);
    }
  };

  const currentPath = client
    ? `/client/${client.clientProfile.id}?newTab=Tasks`
    : undefined;

  const handleTaskPress = useCallback(
    (task: TaskType) => {
      captureAnalytics(AnalyticsEvent.TaskViewed, {
        source: TaskAccessSource.ClientProfileTasksTab,
      });

      router.navigate({
        pathname: `/task/${task.id}`,
        params: { arrivedFrom: currentPath },
      });
    },
    [currentPath],
  );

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

  if (!client?.clientProfile.id) {
    throw new Error('Something went wrong. Please try again.');
  }

  function openTaskForm() {
    const flowId = createFlowId();

    captureAnalytics(AnalyticsEvent.TaskFormOpened, {
      source: TaskCreationSource.ClientProfileTasksTab,
      mode: FormMode.Create,
      flow_id: flowId,
    });

    showModalScreen({
      presentation: 'fullScreenModal',
      renderContent: ({ close }) => (
        <TaskForm
          onCancel={close}
          onSubmit={(task) => onSubmit(task, close, flowId)}
          initialValues={{ teamId: teamPreference }}
        />
      ),
      title: 'Follow-Up Task',
    });
  }

  const serverFilters = toTaskFilter({
    search,
    ...toModelFilterValues(currentFilters),
    clientProfileLookup: { exact: client.clientProfile.id },
  });

  return (
    <View style={styles.container} testID="client-view-tasks">
      <SearchBar
        style={styles.searchBar}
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
        style={styles.filters}
        key={filtersKey}
        selected={currentFilters}
        onChange={onFilterChange}
        filters={['teamIds', 'taskStatus', 'authors', 'organizations']}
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
  searchBar: {
    marginBottom: Spacings.xs,
  },
  filters: {
    marginBottom: Spacings.sm,
  },
});
