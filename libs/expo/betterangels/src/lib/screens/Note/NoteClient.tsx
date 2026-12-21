import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { Avatar, TextMedium } from '@monorepo/expo/shared/ui-components';
import { View } from 'react-native';
interface INoteClientProps {
  clientProfile?: {
    firstName?: string | null;
    lastName?: string | null;
    profilePhoto?: { url?: string | null } | null;
  } | null;
}

export default function NoteClient(props: INoteClientProps) {
  const { clientProfile } = props;
  if (!clientProfile) {
    return null;
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Avatar
        mr="xs"
        size="sm"
        imageUrl={clientProfile?.profilePhoto?.url}
        accessibilityLabel={`client's profile photo`}
        accessibilityHint={`client's profile photo`}
      />
      <View style={{ paddingRight: Spacings.lg }}>
        <TextMedium selectable size="sm" color={Colors.PRIMARY_EXTRA_DARK}>
          {[clientProfile.firstName, clientProfile.lastName]
            .filter(Boolean)
            .join(' ')}
        </TextMedium>
      </View>
    </View>
  );
}
