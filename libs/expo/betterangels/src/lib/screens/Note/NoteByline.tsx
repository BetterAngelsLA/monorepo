import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  Avatar,
  TextMedium,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { View } from 'react-native';
import { NoteSummaryQuery } from './__generated__/NoteSummary.generated';

interface INoteBylineProps {
  createdBy?: NoteSummaryQuery['note']['createdBy'];
  organization?: { name?: string | null } | null;
  team?: { name?: string | null } | null;
}

export default function NoteByline(props: INoteBylineProps) {
  const { createdBy, organization, team } = props;

  const authorName = createdBy
    ? `${createdBy.firstName} ${createdBy.lastName}`
    : 'Unknown User';

  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: Spacings.xs,
      }}
    >
      <Avatar
        mr="xs"
        size="sm"
        accessibilityLabel={`interaction author's photo`}
        accessibilityHint={`interaction author's photo`}
      />
      <View
        style={{
          flex: 1,
          justifyContent: 'space-between',
          marginBottom: Spacings.xs,
          marginRight: Spacings.md,
        }}
      >
        <TextMedium selectable size="xsm" color={Colors.PRIMARY_EXTRA_DARK}>
          {authorName}
        </TextMedium>
        {!!organization?.name && (
          <TextRegular selectable size="xs" color={Colors.PRIMARY_EXTRA_DARK}>
            {organization.name}
            {!!team?.name && (
              <TextRegular selectable size="xs">
                {' - '}
                {team.name}
              </TextRegular>
            )}
          </TextRegular>
        )}
      </View>
    </View>
  );
}
