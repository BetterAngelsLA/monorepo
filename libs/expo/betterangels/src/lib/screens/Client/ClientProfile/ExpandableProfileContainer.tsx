import { ChevronLeftIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  EditButton,
  ExpandableContainer,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { toTestId } from '@monorepo/expo/shared/utils';
import { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ClientProfileSectionEnum } from '../../../screenRouting';
import { ClientProfileCardTitles } from './constants';

type TProps = {
  card: ClientProfileSectionEnum;
  openCard: ClientProfileSectionEnum | null;
  children: ReactElement;
  onOpenCloseClick: (card: ClientProfileSectionEnum) => void;
  /**
   * Optional — without it the section renders read-only (no edit button),
   * e.g. for the hmisDirect demo screens.
   */
  onEditClick?: (card: ClientProfileSectionEnum) => void;
};

export function ExpandableProfileContainer(props: TProps) {
  const { card, onEditClick, onOpenCloseClick, openCard, children } = props;

  const isOpen = openCard === card;

  const header = (
    <Header
      card={card}
      isOpen={isOpen}
      onOpenCloseClick={() => onOpenCloseClick(card)}
      onEditClick={onEditClick ? () => onEditClick(card) : undefined}
    />
  );

  return (
    <ExpandableContainer controlled isOpen={isOpen} header={header}>
      {children}
    </ExpandableContainer>
  );
}

type THeader = {
  card: ClientProfileSectionEnum;
  isOpen?: boolean;
  onOpenCloseClick: () => void;
  onEditClick?: () => void;
};

function Header(props: THeader) {
  const { card, isOpen, onEditClick, onOpenCloseClick } = props;

  const title = ClientProfileCardTitles[card];

  return (
    <View style={styles.container}>
      <TextRegular
        size={isOpen ? 'md' : 'sm'}
        style={StyleSheet.flatten([
          styles.titleText,
          isOpen ? styles.titleTextOpen : null,
        ])}
      >
        {title}
      </TextRegular>

      {isOpen && onEditClick && (
        <EditButton
          onClick={onEditClick}
          testId={toTestId(['edit', title])}
          style={styles.editButton}
          accessibilityHint={`edit ${ClientProfileCardTitles[card]}`}
        />
      )}

      <OpenCloseButton
        isOpen={!!isOpen}
        title={title}
        onClick={onOpenCloseClick}
      />
    </View>
  );
}

type TOpenCloseButton = {
  title: string;
  isOpen: boolean;
  onClick: () => void;
};

function OpenCloseButton(props: TOpenCloseButton) {
  const { title, isOpen, onClick } = props;

  const accessibilityHint = isOpen
    ? `close ${title} section`
    : `open ${title} section`;

  const testId = isOpen ? `collapse-${title}` : `expand-${title}`;

  return (
    <Pressable
      onPress={onClick}
      testID={toTestId([testId])}
      accessible
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        {
          backgroundColor: pressed ? Colors.GRAY_PRESSED : undefined,
          marginLeft: 'auto',
          ...styles.openCloseButton,
        },
      ]}
    >
      <ChevronLeftIcon size="sm" rotate={isOpen ? '90deg' : '-90deg'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  titleText: {
    flexShrink: 1,
    paddingVertical: Spacings.sm,
  },
  titleTextOpen: {
    fontFamily: 'Poppins-SemiBold',
  },
  editButton: {
    marginLeft: Spacings.xs,
  },
  openCloseButton: {
    width: Spacings.xl,
    height: Spacings.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
