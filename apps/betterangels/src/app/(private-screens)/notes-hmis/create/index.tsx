import { NoteCreateHmis } from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
  clientHmisId: string;
  clientUniqueIdentifier?: string;
  arrivedFrom?: string;
};

export default function InteractionsCreateScreenHmis() {
  const { clientHmisId, clientUniqueIdentifier, arrivedFrom } =
    useLocalSearchParams<TSearchParams>();

  if (!clientHmisId) {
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
