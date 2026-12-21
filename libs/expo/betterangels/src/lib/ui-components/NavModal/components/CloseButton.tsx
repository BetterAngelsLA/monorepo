import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors } from '@monorepo/expo/shared/static';
import { Pressable, ViewStyle } from 'react-native';

type TProps = {
  onPress: () => void;
  style?: ViewStyle;
  testID?: string;
};

export function CloseButton(props: TProps) {
  const { onPress, style, testID } = props;

  return (
    <Pressable
      style={style}
      accessible
      accessibilityHint="closes the modal"
      accessibilityRole="button"
      accessibilityLabel="close"
      testID={testID}
      onPress={onPress}
    >
      <PlusIcon size="md" color={Colors.BLACK} rotate="45deg" />
    </Pressable>
  );
}
