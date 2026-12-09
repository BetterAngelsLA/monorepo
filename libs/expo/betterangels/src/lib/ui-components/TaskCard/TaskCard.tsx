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

/**
 * A client resolved outside the task row. Clarity owns an HMIS client, so the
 * card takes the name and photo from the client read rather than storing a
 * copy on the task.
 */
export type TTaskClientOverride = {
  id: string;
  name: string;
  photoUrl?: string | null;
  photoHeaders?: Record<string, string> | null;
};

type TaskCardProps = {
  task: TaskType;
  onPress?: (task: TaskType) => void;
  onClientPress?: (clientProfileId: string) => void;
  variant?: TaskCardVariant;
  clientOverride?: TTaskClientOverride;
};

export function TaskCard(props: TaskCardProps) {
  const {
    task,
    onPress,
    onClientPress,
    variant = 'default',
    clientOverride,
  } = props;
  const { clientProfile } = task;
  const profileName = clientProfile
    ? [clientProfile.firstName, clientProfile.lastName]
        .filter(Boolean)
        .join(' ')
    : undefined;
  const clientName = profileName || clientOverride?.name;
  const clientId =
    (profileName ? clientProfile?.id : undefined) ??
    clientOverride?.id ??
    task.clientHmisId;
  const clientPhotoUrl =
    (profileName ? clientProfile?.profilePhoto?.url : undefined) ??
    clientOverride?.photoUrl;
  const clientPhotoHeaders = profileName
    ? undefined
    : clientOverride?.photoHeaders;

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
          {variant !== 'withoutClient' && !!clientName && (
            <TaskCardClient
              style={styles.person}
              firstName={clientName}
              profilePhotoUrl={clientPhotoUrl}
              profilePhotoHeaders={clientPhotoHeaders}
              onPress={
                onClientPress && clientId
                  ? () => onClientPress(clientId)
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
