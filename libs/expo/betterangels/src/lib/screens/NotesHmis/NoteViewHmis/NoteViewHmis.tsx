import { useApiConfig } from '@monorepo/ba-platform';
import { useQuery } from '@apollo/client/react';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  isAuthErrorHmisDirect,
<<<<<<< HEAD
  resolveHmisBaseUrl,
} from '../../../hmisDirect/api';
import {
  useClientNoteHmis,
  useHmisRelink,
=======
  resolveHmisBaseUrl,
} from '../../../hmisDirect/api';
import {
  useClientNoteHmis,
  useHmisRelink,
>>>>>>> 0e45aa7d (refactor(hmis): finish the Hmis naming on the files this branch adds)
} from '../../../hmisDirect/hooks';
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';
import { HeaderSlot } from '../../../navigation';
import { MainScrollContainer } from '../../../ui-components';
import { HmisNoteLinkagesDocument } from '../graphql/__generated__/noteLinkages.generated';

type TProps = {
  /** The client's Clarity id: every Clarity note call is addressed under it. */
  clientHmisId: string;
  /** The note's Clarity id. There is no local note row. */
  noteHmisId: string;
};

export function NoteViewHmis(props: TProps) {
  const { clientHmisId, noteHmisId } = props;
  const scrollRef = useRef<ScrollView>(null);

  const navigation = useNavigation();
  const router = useRouter();
  const { apiUrl } = useApiConfig();
<<<<<<< HEAD
  const relink = useHmisRelink(resolveHmisBaseUrl(apiUrl));

  const { data: note, isLoading, error } = useClientNoteHmis(
=======
  const relink = useHmisRelink(resolveHmisBaseUrl(apiUrl));

  const { data: note, isLoading, error } = useClientNoteHmis(
>>>>>>> 0e45aa7d (refactor(hmis): finish the Hmis naming on the files this branch adds)
    clientHmisId,
    noteHmisId,
  );

  // Our attachments only: the note's own content is Clarity's.
  const { data: linkagesData } = useQuery(HmisNoteLinkagesDocument, {
    variables: { clientHmisId, noteHmisId },
    skip: !clientHmisId || !noteHmisId,
    fetchPolicy: 'cache-and-network',
  });

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderSlot side="right">
          <TextButton
            color={Colors.WHITE}
            regular
            title="Edit"
            accessibilityHint="edit note form"
            onPress={() =>
              router.navigate({
                pathname: `/notes-hmis/${noteHmisId}/edit`,
                params: { clientHmisId },
              })
            }
          />
        </HeaderSlot>
      ),
    });
  }, [clientHmisId, noteHmisId, navigation, router]);

  if (isAuthErrorHmisDirect(error)) {
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT} ref={scrollRef}>
        <View style={styles.container}>
          <TextBold size="sm">Your HMIS session has expired.</TextBold>
          <TextRegular size="sm">
            Sign in to HMIS again to read this note — it lives in Clarity, not in
            this app.
          </TextRegular>
          <TextButton
            regular
            title="Sign in to HMIS"
            accessibilityHint="sign in to HMIS again"
            onPress={() => {
              void relink();
            }}
          />
        </View>
      </MainScrollContainer>
    );
  }

  if (isLoading) {
    return <LoadingView />;
  }

  if (!note) {
    return null;
  }

  const linkages = linkagesData?.hmisNoteLinkages;
  const body = stripHtml(note.note ?? '');
  const street = linkages?.location?.address?.street;

  return (
    <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT} ref={scrollRef}>
      <View style={styles.container}>
        {!!note.title && <TextBold>{note.title}</TextBold>}
        {!!note.date && <TextRegular size="sm">{note.date}</TextRegular>}

        {!!body && (
          <View>
            <TextBold mb="xs">Note</TextBold>
            <View style={styles.noteContainer}>
              <TextRegular selectable>{body}</TextRegular>
            </View>
          </View>
        )}

        {!!street && (
          <View>
            <TextBold mb="xs">Location</TextBold>
            <TextRegular selectable>{street}</TextRegular>
          </View>
        )}

        {!!linkages?.providedServices?.length && (
          <View>
            <TextBold mb="xs">Provided services</TextBold>
            {linkages.providedServices.map((service) => (
              <TextRegular key={service.id} size="sm">
                {service.service?.label}
              </TextRegular>
            ))}
          </View>
        )}

        {!!linkages?.requestedServices?.length && (
          <View>
            <TextBold mb="xs">Requested services</TextBold>
            {linkages.requestedServices.map((service) => (
              <TextRegular key={service.id} size="sm">
                {service.service?.label}
              </TextRegular>
            ))}
          </View>
        )}

        {!!linkages?.tasks?.length && (
          <View>
            <TextBold mb="xs">Tasks</TextBold>
            {linkages.tasks.map((task) => (
              <TextRegular key={task.id} size="sm">
                {task.summary}
              </TextRegular>
            ))}
          </View>
        )}
      </View>
    </MainScrollContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.WHITE,
    marginBottom: Spacings.xs,
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.md,
    gap: Spacings.md,
    borderRadius: Radiuses.xs,
    borderColor: Colors.NEUTRAL_LIGHT,
    borderWidth: 1,
  },
  noteContainer: {
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
    padding: Spacings.sm,
    borderRadius: Radiuses.xxs,
  },
});
