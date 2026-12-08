import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import NoteCardByline from '../NoteCard/NoteCardByline';
import NoteCardFooter from '../NoteCard/NoteCardFooter';
import NoteCardHeader from '../NoteCard/NoteCardHeader';
import NoteCardServices from '../NoteCard/NoteCardServices';
import { Pressable, StyleSheet } from 'react-native';
import { THmisNoteCard } from './types';

interface INoteCardProps {
  hmisNote: THmisNoteCard;
  hasBorder?: boolean;
  onPress?: () => void;
}

export default function NoteCardHmis(props: INoteCardProps) {
  const { hmisNote, hasBorder, onPress } = props;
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
      {!!hmisNote.title && <NoteCardHeader purpose={hmisNote.title} />}
      {!!hmisNote.createdBy && (
        <NoteCardByline
          createdBy={hmisNote.createdBy}
          organization={hmisNote.createdBy.organizationsOrganization?.[0]}
        />
      )}
      {(!!hmisNote.providedServices?.length ||
        !!hmisNote.requestedServices?.length) && (
        <NoteCardServices
          note={
            {
              providedServices: hmisNote.providedServices ?? [],
              requestedServices: hmisNote.requestedServices ?? [],
            } as never
          }
        />
      )}
      {!!(
        hmisNote.location?.address?.formattedAddress ||
        hmisNote.location?.address?.street
      ) && (
        <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
          {`Location: ${
            hmisNote.location.address.formattedAddress ??
            hmisNote.location.address.street
          }`}
        </TextRegular>
      )}
      {!!hmisNote.bodyText && (
        <TextRegular size="sm" numberOfLines={3}>
          {hmisNote.bodyText}
        </TextRegular>
      )}
      {!!hmisNote.date && (
        <NoteCardFooter
          isSubmitted={hmisNote.isSubmitted ?? true}
          interactedAt={hmisNote.date}
        />
      )}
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
