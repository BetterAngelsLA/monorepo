import { useClientPhotoHmis } from '../../hmisDirect/hooks';
import {
  IdCardOutlineIcon,
  UserOutlineIcon,
} from '@monorepo/expo/shared/icons';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  Avatar,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { Pressable, StyleSheet, View } from 'react-native';
import { THmisClientProfile, HmisSuffixEnum } from '../../apollo';
import { enumDisplaySuffixHmis } from '../../static';
import { formatScalarDate } from '@monorepo/shared/scalars';
export interface IClientCardProps {
  client: THmisClientProfile;
  onPress?: () => void;
  photoHeaders?: Record<string, string> | null;
}

export function ClientCardHmis(props: IClientCardProps) {
  const {
    client: {
      hmisId: clientId,
      firstName,
      lastName,
      birthDate,
      alias,
      nameSuffix,
      age,
      uniqueIdentifier,
      hasPhoto,
    },
    onPress,
  } = props;
  const { thumbnailUri, headers } = useClientPhotoHmis(
    clientId,
    hasPhoto,
    props.photoHeaders,
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.container,
        pressed && onPress && styles.pressed,
      ]}
    >
      <Avatar
        accessibilityLabel={`client's profile photo`}
        accessibilityHint={`client's profile photo`}
        size="xl"
        mr="xs"
        imageUrl={thumbnailUri}
        headers={headers}
      />
      <View style={{ gap: Spacings.xxs, flex: 2 }}>
        <TextBold size="sm">
          {firstName} {lastName}{' '}
          {nameSuffix &&
            !['NO_ANSWER', 'DONT_KNOW'].includes(nameSuffix) &&
            `${enumDisplaySuffixHmis[nameSuffix as HmisSuffixEnum]} `}
          {alias && `(${alias})`}
        </TextBold>

        {!!birthDate && (
          <View style={styles.row}>
            <UserOutlineIcon mr="xxs" size="sm" color={Colors.NEUTRAL_DARK} />
            <TextRegular size="xs">
              {formatScalarDate(birthDate, 'MM/dd/yyyy')}
              {typeof age === 'number' ? ` (${age})` : ''}
            </TextRegular>
          </View>
        )}

        {!!uniqueIdentifier && (
          <View style={styles.row}>
            <IdCardOutlineIcon size="sm" mr="xxs" color={Colors.NEUTRAL_DARK} />
            <TextRegular size="xs">HMIS ID: {uniqueIdentifier}</TextRegular>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radiuses.xs,
    paddingVertical: Spacings.sm,
    paddingHorizontal: Spacings.xs,
    backgroundColor: Colors.WHITE,
    gap: Spacings.xxs,
  },
  pressed: {
    backgroundColor: Colors.GRAY_PRESSED,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 0,
    marginBottom: 0,
  },
});
