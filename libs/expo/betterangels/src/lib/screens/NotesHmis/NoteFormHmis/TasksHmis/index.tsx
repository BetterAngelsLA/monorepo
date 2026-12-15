import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  CTAButton,
  FieldCard,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { View } from 'react-native';
import { useModalScreen } from '../../../../providers';

import { useFormContext } from 'react-hook-form';

import { DraftTask } from '../formSchema';
import TaskModalHmis from './TaskModalHmis';

type TasksHmisProps = {
  tasks: DraftTask[];
};

export default function TasksHmis(props: TasksHmisProps) {
  const { tasks } = props;
  const { showModalScreen } = useModalScreen();
  const { setValue } = useFormContext();

  const openModal = (taskToEdit?: DraftTask) => {
    const taskProp = taskToEdit
      ? ({
          id: taskToEdit.id,
          summary: taskToEdit.summary,
          description: taskToEdit.description || '',
          status: taskToEdit.status,
          teamId: taskToEdit.teamId,
          assigneeId: taskToEdit.assigneeId,
          markedForDeletion: taskToEdit.markedForDeletion,
        } as DraftTask)
      : undefined;

    showModalScreen({
      presentation: 'fullScreenModal',
      title: 'Follow-Up Task',
      renderContent: ({ close }) => (
        <TaskModalHmis
          task={taskProp}
          closeModal={close}
          onSubmit={(data) =>
            setValue(
              'tasks',
              [data, ...tasks.filter((t) => t.id !== data.id)],
              { shouldDirty: true },
            )
          }
          onDelete={
            taskProp?.id
              ? () =>
                  setValue(
                    'tasks',
                    tasks.map((t) => {
                      if (t.id === taskProp.id) {
                        return { ...t, markedForDeletion: true };
                      }
                      return t;
                    }),
                    { shouldDirty: true },
                  )
              : undefined
          }
        />
      ),
    });
  };

  const visibleTasks = tasks.filter((item) => !item.markedForDeletion);

  return (
    <FieldCard
      mb="xs"
      actionName={null}
      title="Follow-Up Tasks"
      // With no tasks the header opens the Add modal; the list itself is
      // interactive content, so it is not a card trigger.
      onToggle={visibleTasks.length === 0 ? openModal : undefined}
    >
      <View style={{ gap: Spacings.xs }}>
        {visibleTasks.map((item, index) => (
          <CTAButton
            key={item.id || index}
            onPress={() => openModal(item)}
            label={item.summary || 'Untitled Task'}
          />
        ))}
      </View>

      {/* 3. Bottom Button: ONLY show if we have at least 1 task */}
      {visibleTasks.length > 0 && (
        <View style={{ paddingVertical: Spacings.md }}>
          <TextButton
            title="Add Another Task"
            onPress={() => openModal()}
            color={Colors.PRIMARY}
            accessibilityHint="Adds a new task"
          />
        </View>
      )}
    </FieldCard>
  );
}
