import { StyleProp, ViewStyle } from 'react-native';
import type { HmisDirectClientDetail } from '../../hmisDirect/api/types';
import { useClientPhotoHmis } from '../../hmisDirect/hooks';
import { TaskPersonRow } from '../../ui-components/TaskPersonRow';

type TProps = {
  clientHmisId: string;
  client: HmisDirectClientDetail;
  style?: StyleProp<ViewStyle>;
};

/**
 * The Clarity client on an HMIS task's detail page.
 *
 * The task has no `clientProfile`: Clarity owns the client and the task only
 * carries its id. The mini card already resolves this through `TaskCardHmis`;
 * the detail page needs the same row so it does not look client-less.
 */
export function TaskClientHmis(props: TProps) {
  const { clientHmisId, client, style } = props;
  const name = [client.first_name, client.last_name].filter(Boolean).join(' ');
  const { thumbnailUri, headers } = useClientPhotoHmis(
    clientHmisId,
    Boolean(client.image),
  );

  return (
    <TaskPersonRow
      label="Client"
      name={name}
      avatarUrl={thumbnailUri}
      avatarHeaders={headers}
      style={style}
      expandTouchTarget
      accessibilityLabel={name ? `Client: ${name}` : undefined}
      accessibilityHint="The client this task belongs to"
    />
  );
}
