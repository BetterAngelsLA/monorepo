import { NoteCreateHmis } from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
  clientHmisId: string;
  clientUniqueIdentifier?: string;
  arrivedFrom?: string;
};

export default function InteractionsCreateScreenHmis() {
<<<<<<< HEAD
  const { clientHmisId, arrivedFrom } =
    useLocalSearchParams<TSearchParams>();

  if (!clientHmisId) {
=======
  const { clientId, clientHmisId, clientUniqueIdentifier, arrivedFrom } =
    useLocalSearchParams<TSearchParams>();

  if (!clientId || !clientHmisId) {
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
    throw new Error('Something went wrong. Please try again.');
  }

  return (
    <NoteCreateHmis
      clientHmisId={clientHmisId}
      clientUniqueIdentifier={clientUniqueIdentifier}
      arrivedFrom={arrivedFrom}
    />
  );
}
