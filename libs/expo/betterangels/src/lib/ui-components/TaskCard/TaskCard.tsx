import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { TextBold } from '@monorepo/expo/shared/ui-components';
import { Pressable, StyleSheet, View } from 'react-native';
import { TaskType } from '../../apollo';
import { TaskStatusUpdateSource } from '../../analytics';
import { formatMemberName } from '../../util/formatMemberName';
import TaskStatusBtn from '../TaskStatusBtn';
import TaskCardAssignee from './TaskCardAssignee';
import TaskCardBody from './TaskCardBody';
import TaskCardClient from './TaskCardClient';

type TaskCardVariant = 'default' | 'withoutClient';

type TaskCardProps = {
  task: TaskType;
  onPress?: (task: TaskType) => void;
  onClientPress?: (clientProfileId: string) => void;
  variant?: TaskCardVariant;
};

export function TaskCard(props: TaskCardProps) {
  const { task, onPress, onClientPress, variant = 'default' } = props;
  const { clientProfile } = task;

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        style={styles.body}
        onPress={() => onPress?.(task)}
      >
        <TextBold size="sm" mb="sm">
          {task.summary}
        </TextBold>

        {/*
          Client and assignee sit two-up as labelled people; the creator is a
          single muted line beneath them. Roles are overline captions so they
          label without competing with the names, and a task with no assignee
          simply drops that column rather than leaving a hole.
        */}
        <View style={styles.people}>
          {variant !== 'withoutClient' && clientProfile && (
            <TaskCardClient
              style={styles.person}
              firstName={clientProfile.firstName}
              lastName={clientProfile.lastName}
              profilePhotoUrl={clientProfile.profilePhoto?.url}
              onPress={
                onClientPress
                  ? () => onClientPress(clientProfile.id)
                  : undefined
              }
            />
          )}

          {task.assignee && (
            <TaskCardAssignee style={styles.person} assignee={task.assignee} />
          )}
        </View>

        <TaskCardBody
          description={task.description}
          createdAt={task.createdAt}
          createdBy={formatMemberName(task.createdBy)}
        />
      </Pressable>
      <TaskStatusBtn
        id={task.id}
        status={task.status}
        source={TaskStatusUpdateSource.TaskCard}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Radiuses.xs,
    backgroundColor: Colors.WHITE,
  },
  body: {
    padding: Spacings.sm,
    paddingBottom: Spacings.xxs,
  },
  people: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacings.sm,
    marginBottom: Spacings.xxs,
  },
  person: {
    flexBasis: '45%',
    flexGrow: 1,
  },
});
