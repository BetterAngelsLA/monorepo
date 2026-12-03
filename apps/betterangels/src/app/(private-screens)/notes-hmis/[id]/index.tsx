import { NoteViewHmis } from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
  clientHmisId: string;
};

export default function NoteViewScreenHmis() {
  const { clientHmisId } = useLocalSearchParams<TSearchParams>();
  const { id: noteHmisId } = useLocalSearchParams<{ id: string }>();

  if (!clientHmisId || !noteHmisId) {
    throw new Error('Something went wrong. Please try again.');
  }

  return <NoteViewHmis clientHmisId={clientHmisId} noteHmisId={noteHmisId} />;
}
