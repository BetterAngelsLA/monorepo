import { NoteCreateHmis } from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
  clientId: string;
  clientHmisId: string;
  clientUniqueIdentifier?: string;
  arrivedFrom?: string;
};

export default function InteractionsCreateScreenHmis() {
  const { clientId, clientHmisId, clientUniqueIdentifier, arrivedFrom } =
    useLocalSearchParams<TSearchParams>();

  if (!clientId || !clientHmisId) {
    throw new Error('Something went wrong. Please try again.');
  }

  return (
    <NoteCreateHmis
      clientId={clientId}
      clientHmisId={clientHmisId}
      clientUniqueIdentifier={clientUniqueIdentifier}
      arrivedFrom={arrivedFrom}
    />
  );
}
