import { cloneElement, isValidElement, ReactElement, ReactNode } from 'react';
import BottomActions from '../BottomActions';
import TextButton from '../TextButton';

export type TFormButtons = {
  onSubmit: () => void;
  submitTitle?: string;
  disabled?: boolean;
  onLeftBtnClick?: () => void;
  leftBtnLabel?: string;
  accessibilityHint?: string;
  /** Replace the default Cancel button, e.g. with a discard confirmation. */
  cancel?: ReactNode;
};

export function FormButtons(props: TFormButtons) {
  const {
    submitTitle = 'Save',
    disabled,
    leftBtnLabel = 'Cancel',
    onLeftBtnClick,
    onSubmit,
    accessibilityHint = 'cancel',
    cancel,
  } = props;

  if (!onSubmit) {
    return null;
  }

  const cancelControl =
    cancel && isValidElement(cancel)
      ? cloneElement(
          cancel as ReactElement<{ disabled?: boolean }>,
          typeof disabled === 'boolean' ? { disabled } : {},
        )
      : cancel;

  return (
    <BottomActions
      disabled={disabled}
      submitTitle={submitTitle}
      onSubmit={onSubmit}
      cancel={
        cancelControl ?? (
          <TextButton
            disabled={disabled}
            onPress={onLeftBtnClick}
            fontSize="sm"
            accessibilityHint={accessibilityHint}
            title={leftBtnLabel}
          />
        )
      }
    />
  );
}
