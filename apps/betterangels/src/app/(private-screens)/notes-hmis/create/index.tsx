import {
  NoteCreateHmis,
  readNoteCreateParamsHmis,
} from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
  clientId: string;
  clientHmisId: string;
  arrivedFrom?: string;
};

export default function InteractionsCreateScreenHmis() {
  const { clientId, clientHmisId, arrivedFrom } =
    readNoteCreateParamsHmis(useLocalSearchParams<TSearchParams>());

  return (
    <NoteCreateHmis
      clientId={clientId}
      clientHmisId={clientHmisId}
      arrivedFrom={arrivedFrom}
    />
  );
}
