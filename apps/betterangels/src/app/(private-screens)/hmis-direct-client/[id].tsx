import { ClientHmisDirect } from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

type TSearchParams = {
  id: string;
  arrivedFrom?: string;
};

export default function ClientHmisDirectScreen() {
  const { id, arrivedFrom } = useLocalSearchParams<TSearchParams>();

  if (!id) {
    throw new Error('Something went wrong. Please try again.');
  }

  return <ClientHmisDirect id={id} arrivedFrom={arrivedFrom} />;
}
