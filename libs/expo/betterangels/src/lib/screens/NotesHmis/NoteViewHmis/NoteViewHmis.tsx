import { useQuery } from '@apollo/client/react';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  LoadingView,
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { sanitizeHtmlString } from '@monorepo/expo/shared/utils';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useClientHmisDirect } from '../../../hmisDirect/hooks';
import { HeaderSlot } from '../../../navigation';
import { MainScrollContainer } from '../../../ui-components';
import NoteLocationHmis from './NoteLocationHmis';
import NoteServicesHmis from './NoteServicesHmis';
import NoteTitleHmis from './NoteTitleHmis';
import { ViewNoteHmisDocument } from './__generated__/NoteViewHmis.generated';

type TProps = {
  id: string;
  clientId: string;
};

export function NoteViewHmis(props: TProps) {
  const { id, clientId } = props;
  const scrollRef = useRef<ScrollView>(null);

  const { data, error, loading } = useQuery(ViewNoteHmisDocument, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });
  const hmisNote = data?.hmisNote;

  // The note names its client by Clarity id only — the name is Clarity's, so
  // it is read from Clarity rather than from a local copy of the client.
  const clientHmisId =
    hmisNote?.__typename === 'HmisNoteType' ? hmisNote.clientHmisId : '';
  const { data: client } = useClientHmisDirect(clientHmisId);

  const navigation = useNavigation();
  const router = useRouter();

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
                pathname: `notes-hmis/${id}/edit`,
                params: { clientId },
              })
            }
          />
        </HeaderSlot>
      ),
    });
  }, [id, clientId, navigation, router]);

  if (loading) {
    return <LoadingView />;
  }

  if (error) {
    throw new Error('Something went wrong. Please try again.');
  }

  if (hmisNote?.__typename !== 'HmisNoteType') {
    return null;
  }

  const { note, clientProgram, providedServices, requestedServices } =
    hmisNote;
  const { program } = clientProgram || {};
  const programName = program?.name;
  const clientName = buildFullName(client?.first_name, client?.last_name);
  const sanitizedNote = sanitizeHtmlString(note);

  return (
    <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT} ref={scrollRef}>
      <View style={styles.container}>
        <NoteTitleHmis hmisNote={hmisNote} />

        {!!clientName && <TextBold selectable>{clientName}</TextBold>}

        {!!programName && (
          <View>
            <TextBold mb="xs">Program</TextBold>
            <TextRegular selectable>{programName}</TextRegular>
          </View>
        )}
        {hmisNote.location?.point && <NoteLocationHmis hmisNote={hmisNote} />}

        {((providedServices && providedServices?.length > 0) ||
          (requestedServices && requestedServices.length > 0)) && (
          <NoteServicesHmis note={hmisNote} />
        )}

        {!!sanitizedNote.length && (
          <View>
            <TextBold mb="xs">Note</TextBold>
            <View style={styles.noteContainer}>
              <TextRegular selectable>{sanitizedNote}</TextRegular>
            </View>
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

function buildFullName(
  firstName?: string | null,
  lastName?: string | null,
): string {
  const nameParts = [];

  if (firstName) {
    nameParts.push(firstName);
  }

  if (lastName) {
    nameParts.push(lastName);
  }

  const name = nameParts.join(' ');

  return name.trim();
}
