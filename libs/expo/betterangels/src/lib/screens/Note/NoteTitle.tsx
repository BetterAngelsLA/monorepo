import { TextBold, TextRegular } from '@monorepo/expo/shared/ui-components';
import { parseDateTimeString } from '@monorepo/shared/scalars';
import { format } from 'date-fns';
import { View } from 'react-native';
type TNoteTitle = {
  purpose?: string | null;
  interactedAt?: string | null;
  team?: { name?: string | null } | null;
};

export default function NoteTitle({
  note,
  showTime = true,
}: {
  note: TNoteTitle | undefined;
  /** Clarity note dates carry a day, not a time; do not invent midnight. */
  showTime?: boolean;
}) {
  const interactedAt = parseDateTimeString(note?.interactedAt);

  return (
    <View>
      {!!note?.purpose && (
        <TextBold selectable size="lg" mb="xs">
          {note?.purpose}
        </TextBold>
      )}
      {!!interactedAt && (
        <TextRegular selectable mb="sm" size="sm">
          {format(interactedAt, 'MM/dd/yyyy')}
          {showTime && (
            <>
              {' @ '}
              {format(interactedAt, 'hh:mm a')}
            </>
          )}
        </TextRegular>
      )}
      {!!note?.team?.name && (
        <>
          <TextBold size="sm">Team</TextBold>
          <TextRegular selectable size="sm">
            {note.team.name}
          </TextRegular>
        </>
      )}
    </View>
  );
}
