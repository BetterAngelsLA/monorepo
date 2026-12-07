import { useApolloClient, useMutation } from '@apollo/client/react';
import { Colors } from '@monorepo/expo/shared/static';
import { useEffect, useState } from 'react';
import { TaskStatusEnum, TaskType } from '../../apollo';
import {
  AnalyticsEvent,
  TaskStatusUpdateSource,
  captureAnalytics,
  toAnalyticsValue,
} from '../../analytics';
import { useSnackbar } from '../../hooks';
import { enumDisplayTaskStatus } from '../../static';
import SelectStatus from '../SelectStatus';
import { UpdateTaskStatusDocument } from './__generated__/updateTaskStatus.generated';

const OPTIONS = [
  {
    value: TaskStatusEnum.ToDo,
    displayValue: enumDisplayTaskStatus[TaskStatusEnum.ToDo],
    bg: Colors.NEUTRAL_DARK,
    text: Colors.WHITE,
  },
  {
    value: TaskStatusEnum.InProgress,
    displayValue: enumDisplayTaskStatus[TaskStatusEnum.InProgress],
    bg: Colors.WARNING_LIGHT,
    text: Colors.PRIMARY_EXTRA_DARK,
  },
  {
    value: TaskStatusEnum.Completed,
    displayValue: enumDisplayTaskStatus[TaskStatusEnum.Completed],
    bg: Colors.SUCCESS,
    text: Colors.WHITE,
  },
];

type TaskStatusBtnProps = {
  id: TaskType['id'];
  status: TaskType['status'];
  /** Which surface owns the control, so an update can be attributed. */
  source: TaskStatusUpdateSource;
};

export function TaskStatusBtn(props: TaskStatusBtnProps) {
  const { id, status, source } = props;

  const [updateTaskMutation] = useMutation(UpdateTaskStatusDocument);
  const [disabled, setDisabled] = useState(false);
  const { showSnackbar } = useSnackbar();
  const client = useApolloClient();

  const [value, setValue] = useState<TaskStatusEnum>(
    status || TaskStatusEnum.ToDo,
  );

  // Sync external status prop to local state.
  // value intentionally omitted to avoid infinite loop.
  useEffect(() => {
    if (status && status !== value) {
      setValue(status);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, status]);

  const onUpdateTask = async (newStatus: TaskStatusEnum) => {
    // Re-selecting the current status is not an update: skip both the mutation
    // and the event.
    if (newStatus === value) return;

    try {
      setDisabled(true);

      const response = await updateTaskMutation({
        variables: {
          data: {
            id,
            status: newStatus,
          },
        },
        errorPolicy: 'all',

        update(cache, { data }) {
          const payload = data?.updateTask;
          if (!payload) return;

          if (payload.__typename !== 'TaskType') {
            return;
          }

          const entityId = cache.identify({
            __typename: 'TaskType',
            id: payload.id,
          });
          if (entityId) {
            cache.modify({
              id: entityId,
              fields: {
                // A payload without a status leaves the cached status alone:
                // the control keeps its value too, and the two must agree.
                status: (existing) => payload.status ?? existing,
                updatedAt: () => payload.updatedAt ?? new Date().toISOString(),
              },
            });
          }
        },
      });

      const updatedTask = response.data?.updateTask;

      if (!updatedTask) {
        throw new Error('mutation failed');
      }

      /**
       * A refusal arrives as `OperationInfo` in `data`, not as a thrown error,
       * so it needs handling here: the worker tapped a status and nothing
       * moved, and `messages[0]` is the only reason the server gave. Without
       * this the control simply does nothing, which reads as a dead button.
       */
      if (updatedTask.__typename === 'OperationInfo') {
        showSnackbar({
          message:
            updatedTask.messages[0]?.message ??
            'Could not update the status. Please try again.',
          type: 'error',
        });

        return;
      }

      /**
       * The server decides what the status became. `status` is nullable in the
       * payload, so a `TaskType` without one is not a confirmed move either:
       * the control keeps the value it had and nothing is reported.
       */
      if (updatedTask.status) {
        const persisted = updatedTask.status;

        // Only a persisted status may move the control. Setting the requested
        // one here (or in `finally`, as this used to) shows the worker a status
        // the server rejected.
        setValue(persisted);

        captureAnalytics(AnalyticsEvent.TaskStatusUpdated, {
          from: toAnalyticsValue(value),
          to: toAnalyticsValue(persisted),
          source,
        });
      }
    } catch (error) {
      console.error('Task status update error:', error);

      showSnackbar({
        message: 'Something went wrong. Please try again.',
        type: 'error',
      });

      // 'TaskType' is the GraphQL typename the queries return; 'Task' never
      // matches a cached entity, so this rollback silently did nothing.
      const cacheId = client.cache.identify({ __typename: 'TaskType', id });
      client.cache.modify({
        id: cacheId,
        fields: {
          status: () => status,
        },
      });
    } finally {
      setDisabled(false);
    }
  };

  useEffect(() => {
    if (status == null) return;
    setValue((prev) => (prev === status ? prev : status));
  }, [status]);

  return (
    <SelectStatus
      disabled={disabled}
      onChange={(status) => onUpdateTask(status as TaskStatusEnum)}
      options={OPTIONS}
      value={value}
      title="Status"
    />
  );
}
