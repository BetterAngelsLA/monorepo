import { getFileUrlsHmis } from '@monorepo/expo/shared/clients';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  ReplayMask,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { formatScalarDate } from '@monorepo/shared/scalars';
import { Image } from 'expo-image';
import { useNavigation } from 'expo-router';
import { useLayoutEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useHmisFileHeadersHmis } from '../../hmisDirect/hooks';

export type FileInfoHmisProps = {
  id: string;
  label?: string;
  createdAt?: string;
  clientId?: string;
};

export default function FileInfoScreenHmis(props: FileInfoHmisProps) {
  const { id, label, createdAt, clientId } = props;
  const navigation = useNavigation();
  const { headers, baseUrl } = useHmisFileHeadersHmis();

  const contentUri =
    baseUrl && headers && clientId && id
      ? getFileUrlsHmis(baseUrl, clientId, id).content
      : null;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: label || 'Document',
    });
  }, [label, navigation]);

  return (
    <View
      style={{
        flex: 1,
        padding: Spacings.md,
        backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
      }}
    >
      <View style={styles.fileContainer}>
        <TextBold size="lg">{label || `Document ${id}`}</TextBold>
        {!!contentUri && (
          <View style={styles.previewContainer}>
            <ReplayMask style={styles.previewImage}>
              <Image
                style={StyleSheet.absoluteFill}
                source={{
                  uri: contentUri,
                  headers: headers ?? undefined,
                }}
                contentFit="contain"
                accessibilityIgnoresInvertColors
              />
            </ReplayMask>
          </View>
        )}
      </View>
      {!!createdAt && (
        <TextRegular textAlign="right" size="sm">
          Uploaded on {formatScalarDate(createdAt, 'MM/dd/yyyy')}
        </TextRegular>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  fileContainer: {
    backgroundColor: Colors.WHITE,
    padding: Spacings.sm,
    borderRadius: Radiuses.xs,
    marginBottom: Spacings.xs,
  },
  previewContainer: {
    marginTop: Spacings.sm,
    borderRadius: Radiuses.xs,
    overflow: 'hidden',
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  previewImage: {
    width: '100%',
    minHeight: 200,
    aspectRatio: 1,
  },
});
