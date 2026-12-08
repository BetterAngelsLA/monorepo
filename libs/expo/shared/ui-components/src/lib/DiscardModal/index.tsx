import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { ReactElement, cloneElement, useState } from 'react';
import type { ButtonProps, GestureResponderEvent } from 'react-native';
import { View } from 'react-native';
import BasicModal from '../BasicModal';
import Button from '../Button';
import TextBold from '../TextBold';
import TextButton from '../TextButton';
import TextRegular from '../TextRegular';

type TProps = {
  title: string;
  body: string;
  onDiscard: () => void;
  /** Optional trigger. Omit it to drive the modal with `visible`/`onClose`. */
  button?: ReactElement<ButtonProps>;
  /** Controlled visibility; use with `onClose` for system-back interception. */
  visible?: boolean;
  onClose?: () => void;
  /**
   * Ask before discarding. When false the trigger discards immediately, which
   * lets a caller keep one mounted modal and still let an untouched form leave
   * without a prompt.
   */
  when?: boolean;
  disabled?: boolean;
};

export default function DiscardModal({
  title,
  body,
  onDiscard,
  button,
  visible: controlledVisible,
  onClose,
  when = true,
  disabled = false,
}: TProps) {
  const [internalVisible, setInternalVisible] = useState(false);
  const isControlled = controlledVisible !== undefined;
  const modalVisible = controlledVisible ?? internalVisible;

  const close = () => {
    if (isControlled) {
      onClose?.();
    } else {
      setInternalVisible(false);
    }
  };

  const clonedButton = button
    ? cloneElement(button, {
        disabled: disabled || button.props.disabled,
        onPress: (e?: GestureResponderEvent) => {
          if (disabled) return;

          if (!when) {
            button.props.onPress?.(e);
            onDiscard();

            return;
          }

          setInternalVisible(true);
          button.props.onPress?.(e);
        },
      })
    : null;

  return (
    <>
      {clonedButton}
      {modalVisible && (
        <BasicModal visible onClose={close}>
          <TextBold size="lg">{title}</TextBold>
          <TextRegular size="sm" style={{ marginTop: Spacings.sm }}>
            {body}
          </TextRegular>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: Spacings.lg,
            }}
          >
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <TextButton
                title="Keep Editing"
                testId="discard-modal-cancel"
                accessibilityHint="dismiss the dialog and continue editing"
                color={Colors.PRIMARY}
                fontSize="sm"
                onPress={close}
              />
            </View>
            <View style={{ flex: 1, marginLeft: Spacings.xs }}>
              <Button
                title="Discard"
                testID="discard-modal-confirm"
                accessibilityHint="discard unsaved changes"
                variant="primary"
                size="full"
                fontSize="sm"
                disabled={disabled}
                onPress={() => {
                  onDiscard();
                  close();
                }}
              />
            </View>
          </View>
        </BasicModal>
      )}
    </>
  );
}
