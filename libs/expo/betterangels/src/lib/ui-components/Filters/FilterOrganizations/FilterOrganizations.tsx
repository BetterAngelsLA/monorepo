import { Filters, TFilterOption } from '@monorepo/expo/shared/ui-components';
import { useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useModalScreen } from '../../../providers';
import { FilterOrganizationsOptions } from './FilterOrganizationsOptions';
import { ModalName } from '../../../analytics';

type TProps = {
  /** Which filter this sheet is, for analytics. */
  modalName: ModalName;
  buttonLabel: string;
  onChange: (filters: TFilterOption[]) => void;
  initialSelected?: TFilterOption[];
  title?: string;
  searchPlaceholder?: string;
  style?: StyleProp<ViewStyle>;
};

export function FilterOrganizations(props: TProps) {
  const {
    modalName,
    buttonLabel,
    onChange,
    initialSelected = [],
    title,
    searchPlaceholder,
    style,
  } = props;

  const [selected, setSelected] = useState<TFilterOption[]>(initialSelected);
  const { showModalScreen } = useModalScreen();

  function showOptionsScreen() {
    showModalScreen({
      name: modalName,
      presentation: 'modal',
      renderContent: ({ close }) => (
        <FilterOrganizationsOptions
          initialSelected={selected}
          onCommit={(next: TFilterOption[]) => {
            setSelected(next);
            onChange(next);
            close();
          }}
          searchPlaceholder={searchPlaceholder}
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
