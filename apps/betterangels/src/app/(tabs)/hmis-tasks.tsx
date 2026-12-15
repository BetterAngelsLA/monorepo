import { Header, Tasks } from '@monorepo/expo/betterangels';
import { View } from 'react-native';
import Logo from '../assets/images/logo.svg';

/**
 * The second HMIS bottom tab. It keeps HMIS Clients and Tasks on either side
 * of the centered add button; a single visible tab otherwise stretches under
 * the button and hides the destination label.
 */
export default function HmisTasksScreen() {
  return (
    <View style={{ flex: 1 }}>
      <Header title="Tasks" Logo={Logo} />
      <Tasks arrivedFrom="/hmis-tasks" />
    </View>
  );
}
