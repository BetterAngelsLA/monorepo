import { useClientPhotoContentUriHmis } from '@monorepo/expo/shared/clients';
import type { HmisDirectClientDetail } from '../../hmisDirect/api/types';
import { TaskType } from '../../apollo';
import { TaskCard } from './TaskCard';

type TProps = {
  task: TaskType;
  /** Resolved once for the list; this card must not mount its own read. */
  client?: HmisDirectClientDetail;
  onPress?: (task: TaskType) => void;
  onClientPress?: (clientId: string) => void;
};

/**
 * A task card for an HMIS client.
 *
 * The task carries Clarity's client id, not a copy of the client. The name and
 * photo are read from Clarity here, cached by react-query under the same key the
 * client screen uses, and the card only gets a display override.
 */
export function TaskCardHmis(props: TProps) {
  const { task, client, onPress, onClientPress } = props;
  const clientId = task.clientHmisId;
  const { thumbnailUri, headers } = useClientPhotoContentUriHmis(clientId);

  const name = [client?.first_name, client?.last_name]
    .filter(Boolean)
    .join(' ');

  return (
    <TaskCard
      task={task}
      onPress={onPress}
      onClientPress={onClientPress}
      clientOverride={
        clientId && name
          ? {
              id: clientId,
              name,
              photoUrl: thumbnailUri,
              photoHeaders: headers,
            }
          : undefined
      }
    />
  );
}
