import { formatTeamDisplayName } from '@monorepo/ba-platform';
import { Spacings } from '@monorepo/expo/shared/static';
import { Picker } from '@monorepo/expo/shared/ui-components';
import { View } from 'react-native';
import { useOrgTeams } from '../../hooks';

interface ITeamProps {
  teamId?: string | null;
  onTeamChange: (value: string | null) => void;
}

export default function Team(props: ITeamProps) {
  const { teamId, onTeamChange } = props;
  const { teams } = useOrgTeams();

  return (
    <View style={{ marginBottom: Spacings.xs }}>
      <Picker
        allowSelectNone
        placeholder="Select Team"
        selectedValue={teamId ?? undefined}
        items={teams
          // Keep a selected team visible even when it has been deactivated.
          // The selected id can arrive after mount (validated default), so read
          // the current prop rather than a mount-time copy.
          .filter((t) => t.isActive || t.id === teamId)
          .map((t) => ({
            value: t.id,
            displayValue: formatTeamDisplayName(t),
          }))}
        onChange={(t) => onTeamChange((t as string) || null)}
      />
    </View>
  );
}
