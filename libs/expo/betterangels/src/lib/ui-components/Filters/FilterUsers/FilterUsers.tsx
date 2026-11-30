import { Filters, TFilterOption } from '@monorepo/expo/shared/ui-components';
import { useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useModalScreen } from '../../../providers';
import { FilterUserOptions } from './FilterUserOptions';
import { ModalName } from '../../../analytics';

type TProps = {
  /** Which filter this sheet is, for analytics. */
  modalName: ModalName;
  buttonLabel: string;
  currentUserId?: string;
  currentUserLabel?: string;
  onChange: (filters: TFilterOption[]) => void;
  initialSelected?: TFilterOption[];
  title?: string;
  searchPlaceholder?: string;
  style?: StyleProp<ViewStyle>;
  /** Noun for the "Displaying N of M …" line in the options screen. */
  modelName?: string;
};

export function FilterUsers(props: TProps) {
  const {
    modalName,
    buttonLabel,
    currentUserId,
    currentUserLabel = 'Me',
    onChange,
    initialSelected = [],
    title,
    searchPlaceholder,
    style,
    modelName,
  } = props;

  const [selected, setSelected] = useState<TFilterOption[]>(initialSelected);
  const { showModalScreen } = useModalScreen();

  function showOptionsScreen() {
    showModalScreen({
      name: modalName,
      presentation: 'modal',
      renderContent: ({ close }) => (
        <FilterUserOptions
          initialSelected={selected}
          onCommit={(next: TFilterOption[]) => {
            setSelected(next);
            onChange(next);
            close();
          }}
          searchPlaceholder={searchPlaceholder}
          currentUserLabel={currentUserLabel}
          currentUserId={currentUserId}
          modelName={modelName}
        />
      ),
      title: title,
    });
  }

  return (
    <Filters.Button
      label={buttonLabel}
      selected={selected.map((s) => s.label)}
      onPress={showOptionsScreen}
      style={style}
    />
  );
}
