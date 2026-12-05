import {
  NoteCreateHmis,
  readNoteCreateParamsHmis,
} from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
<<<<<<< HEAD
  clientHmisId: string;
<<<<<<< HEAD
=======
  clientUniqueIdentifier?: string;
=======
  clientId: string;
  clientHmisId: string;
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
  arrivedFrom?: string;
};

export default function InteractionsCreateScreenHmis() {
<<<<<<< HEAD
=======
<<<<<<< HEAD
<<<<<<< HEAD
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
  const { clientHmisId, arrivedFrom } =
    useLocalSearchParams<TSearchParams>();

  if (!clientHmisId) {
    throw new Error('Something went wrong. Please try again.');
  }

  return (
    <NoteCreateHmis
      clientHmisId={clientHmisId}
<<<<<<< HEAD
=======
      clientUniqueIdentifier={clientUniqueIdentifier}
=======
  const { clientId, clientHmisId, arrivedFrom } =
    readNoteCreateParamsHmis(useLocalSearchParams<TSearchParams>());

  return (
    <NoteCreateHmis
      clientId={clientId}
      clientHmisId={clientHmisId}
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
      arrivedFrom={arrivedFrom}
    />
  );
}
