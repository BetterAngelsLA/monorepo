import { View } from 'react-native';
import { ClientLocationsViewModalHmis } from './ClientLocationsViewModalHmis';
import { InteractionsMap } from './map/InteractionsMap';

type TProps = {
  clientHmisId?: string;
};

export function ClientLocationsViewHmis(props: TProps) {
  const { clientHmisId } = props;

  if (!clientHmisId) {
    throw new Error('Something went wrong. Please try again.');
  }

  return (
    <View style={{ flex: 1 }}>
      <InteractionsMap clientHmisId={clientHmisId} />
      <ClientLocationsViewModalHmis clientHmisId={clientHmisId} />
    </View>
  );
}
