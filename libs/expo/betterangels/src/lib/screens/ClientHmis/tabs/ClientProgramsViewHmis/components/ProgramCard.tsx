import { CircleSolidIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { TextBold, TextRegular } from '@monorepo/expo/shared/ui-components';
import { Pressable, StyleSheet, View } from 'react-native';
import { HmisDirectClientProgramItem } from '../../../../../hmisDirect/api';
import {
  formatDateWithRelativeHmis,
  hasStartedHmis,
} from '../../../../../hmisDirect/utils';

type TProps = {
  item: HmisDirectClientProgramItem;
  onPress: (item: HmisDirectClientProgramItem) => void;
};

export function ProgramCard(props: TProps) {
  const { item, onPress } = props;
  const { end_date, program, start_date } = item;

  const isActive = !end_date && hasStartedHmis(start_date);
  const startLabel = start_date ? formatDateWithRelativeHmis(start_date) : '—';
  const endDateText = end_date
    ? formatDateWithRelativeHmis(end_date)
    : isActive
      ? 'Active'
      : '—';

  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${program?.name ?? 'program'} details`}
      accessibilityHint="opens program details and actions"
      testID={`hmis-program-${item.id}`}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
    >
      <View style={styles.nameBlock}>
        <TextBold size="sm" style={styles.name}>
          {program?.name ?? '—'}
        </TextBold>

        {isActive && (
          <View
            accessible
            accessibilityLabel="Currently active"
            accessibilityHint="No end date recorded"
          >
            <CircleSolidIcon size="xs" color={Colors.SUCCESS} />
          </View>
        )}
      </View>

      <View style={styles.dates}>
        <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
          {`Entry: ${startLabel}`}
        </TextRegular>
        <TextRegular size="xs" color={Colors.NEUTRAL_DARK}>
          {'Exit: '}
          <TextRegular
            size="xs"
            color={isActive ? Colors.SUCCESS_DARK : Colors.NEUTRAL_DARK}
          >
            {endDateText}
          </TextRegular>
        </TextRegular>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.WHITE,
    borderRadius: Radiuses.xs,
    paddingVertical: Spacings.sm,
    paddingHorizontal: Spacings.xs,
    gap: Spacings.xs,
  },
  pressed: { opacity: 0.7 },
  nameBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: Spacings.xxs,
  },
  name: {
    flexShrink: 1,
  },
  dates: {
    gap: Spacings.xxs,
  },
});
