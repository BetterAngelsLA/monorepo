import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { formatScalarDate } from '@monorepo/shared/scalars';
import { Image } from 'expo-image';
import { ReplayMask } from '../ReplayMask';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import IconButton from '../IconButton';
import TextRegular from '../TextRegular';

interface IFileCardProps {
  onPress: () => void;
  thumbnail?: ReactNode;
  filename?: string | null;
  url: string;
  createdAt: string;
  testId?: string;
  disabled?: boolean;
  onDelete?: () => void;
}

export function FileCard(props: IFileCardProps) {
  const {
    onPress,
    url,
    filename,
    createdAt,
    thumbnail,
    testId,
    disabled,
    onDelete,
  } = props;

  const content = (
    <>
      <View style={styles.leading}>
        <View style={styles.thumbnail}>
          {!!thumbnail && thumbnail}
          {!thumbnail && (
            <ReplayMask style={{ width: 36, height: 36 }}>
              <Image
                style={StyleSheet.absoluteFill}
                source={{ uri: url }}
                contentFit="cover"
                accessibilityIgnoresInvertColors
              />
            </ReplayMask>
          )}
        </View>
        <View style={styles.meta}>
          <TextRegular numberOfLines={1} size="sm">
            {filename}
          </TextRegular>
        </View>
      </View>

      <TextRegular ellipsizeMode="tail" size="xs" color={Colors.NEUTRAL_DARK}>
        {formatScalarDate(createdAt, 'MM/dd/yyyy')}
      </TextRegular>
    </>
  );

  const row = (
    <Pressable
      onPress={onPress}
      testID={testId}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
      accessibilityHint="opens document modal"
      accessibilityLabel="open document modal"
      accessibilityState={disabled ? { disabled: true } : undefined}
    >
      {content}
    </Pressable>
  );

  if (!onDelete) {
    return row;
  }

  return (
    <View style={styles.rowWithAction}>
      {row}
      <IconButton
        onPress={onDelete}
        variant="secondary"
        borderColor={Colors.NEUTRAL_LIGHT}
        height="sm"
        width="sm"
        accessibilityLabel="delete document"
        accessibilityHint="deletes this document"
      >
        <PlusIcon rotate="45deg" size={10} color={Colors.PRIMARY_EXTRA_DARK} />
      </IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  rowWithAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xs,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radiuses.xs,
    borderWidth: 1,
    borderColor: Colors.NEUTRAL_LIGHT,
    paddingVertical: Spacings.sm,
    paddingHorizontal: Spacings.xs,
    gap: Spacings.xs,
    backgroundColor: Colors.WHITE,
  },
  pressed: {
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
  },
  disabled: {
    opacity: 0.5,
  },
  leading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacings.xs,
    overflow: 'hidden',
    flex: 1,
  },
  thumbnail: {
    height: 36,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    gap: Spacings.xxs,
  },
});
