import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { formatScalarDate } from '@monorepo/shared/scalars';
import { Pressable, StyleSheet } from 'react-native';
import NoteCardBylineHmis from './NoteCardBylineHmis';
import NoteCardClientHmis from './NoteCardClientHmis';
import NoteCardHeaderHmis from './NoteCardHeaderHmis';
import NoteCardServicesHmis from './NoteCardServicesHmis';
import { THmisNoteCard } from './types';

interface INoteCardProps {
  hmisNote: THmisNoteCard;
  variant: 'interactions' | 'clientProfile';
  hasBorder?: boolean;
  onPress?: () => void;
}

export default function NoteCardHmis(props: INoteCardProps) {
  const { hmisNote, variant, hasBorder, onPress } = props;
  const date = formatScalarDate(hmisNote.date, 'MM/dd/yyyy');

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor:
            pressed && onPress ? Colors.GRAY_PRESSED : Colors.WHITE,
          borderColor: Colors.NEUTRAL_LIGHT,
          borderWidth: hasBorder ? 1 : 0,
        },
      ]}
    >
      {!!hmisNote.title && <NoteCardHeaderHmis purpose={hmisNote.title} />}
      {variant === 'interactions' && (
        <NoteCardClientHmis
          clientProfile={hmisNote.hmisClientProfile ?? undefined}
        />
      )}
      <NoteCardBylineHmis createdBy={hmisNote.createdBy} />
      {(!!hmisNote.providedServices?.length ||
        !!hmisNote.requestedServices?.length) && (
        <NoteCardServicesHmis note={hmisNote} />
      )}
      {!!hmisNote.bodyText && (
        <TextRegular size="sm" numberOfLines={3}>
          {hmisNote.bodyText}
        </TextRegular>
      )}
      {!!date && <TextRegular size="sm">{date}</TextRegular>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacings.sm,
    gap: Spacings.xs,
    borderRadius: Radiuses.xs,
  },
});
