import { useApiConfig } from '@monorepo/ba-platform';
import { useMutation } from '@apollo/client/react';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  ControlledInput,
  LoadingView,
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { FormProvider, useForm } from 'react-hook-form';
import { useSnackbar } from '../../../hooks';
import {
<<<<<<< HEAD
  createApiClientHmis,
  isAuthErrorHmisDirect,
  resolveHmisBaseUrl,
} from '../../../hmisDirect/api';
import {
  useClientNoteHmis,
  useHmisRelink,
=======
  createApiClient,
  isAuthErrorHmisDirect,
  resolveBaseUrl,
} from '../../../hmisDirect/api';
import {
  useClientNote,
  useRelink,
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
} from '../../../hmisDirect/hooks';
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';
import { MainScrollContainer } from '../../../ui-components';
import { UnlinkHmisNoteDocument } from '../graphql/__generated__/unlinkHmisNote.generated';

type TProps = {
  clientHmisId: string;
  noteHmisId: string;
};

type TForm = {
  title: string;
  note: string;
};

export function NoteEditHmis(props: TProps) {
  const { clientHmisId, noteHmisId } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const { showSnackbar } = useSnackbar();
<<<<<<< HEAD
  const relink = useHmisRelink(resolveHmisBaseUrl(apiUrl));
=======
  const relink = useRelink(resolveBaseUrl(apiUrl));
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)

  const methods = useForm<TForm>({ defaultValues: { title: '', note: '' } });
  const { handleSubmit, reset, formState } = methods;

  const [isDeleting, setIsDeleting] = useState(false);

  const apiClient = useMemo(
<<<<<<< HEAD
    () => createApiClientHmis(resolveHmisBaseUrl(apiUrl)),
    [apiUrl],
  );

  const { data: note, isLoading, error } = useClientNoteHmis(
=======
    () => createApiClient(resolveBaseUrl(apiUrl)),
    [apiUrl],
  );

  const { data: note, isLoading, error } = useClientNote(
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
    clientHmisId,
    noteHmisId,
  );

  const [unlinkNote] = useMutation(UnlinkHmisNoteDocument);

  useEffect(() => {
    if (!note) return;

    reset({ title: note.title ?? '', note: stripHtml(note.note ?? '') });
  }, [note, reset]);

  const onSubmit = async (values: TForm) => {
    try {
      const originalBody = note?.note ?? '';
      // The editor shows the body as plain text, but Clarity stores HTML.
      // Sending the flattened text back would destroy the formatting of a note
      // the user only re-titled, so an untouched body is sent exactly as it
      // came; only an edited body is written as the plain text it now is.
      const bodyUnchanged = values.note === stripHtml(originalBody);

      await apiClient.updateNote(clientHmisId, noteHmisId, {
        clientNote: {
          title: values.title,
          note: bodyUnchanged ? originalBody : values.note,
          // The date is Clarity's; this screen does not change it.
          date: note?.date ?? null,
        },
      });

      router.back();
    } catch (submitError) {
      if (isAuthErrorHmisDirect(submitError)) {
        showSnackbar({
          message: 'Your HMIS session has expired. Sign in to HMIS again.',
          type: 'error',
        });
        return;
      }

      showSnackbar({
        message: 'Could not save the note. Please try again.',
        type: 'error',
      });
    }
  };

  const onDelete = async () => {
    setIsDeleting(true);

    try {
      await apiClient.deleteNote(clientHmisId, noteHmisId);

      // Clarity cannot cascade to us: say that everything we held about this
      // note goes with it, so the map stops drawing it.
      await unlinkNote({
        variables: { data: { clientHmisId, noteHmisId } },
        errorPolicy: 'all',
      });

      router.replace(`/hmis-direct-client/${clientHmisId}`);
    } catch (deleteError) {
      if (isAuthErrorHmisDirect(deleteError)) {
        showSnackbar({
          message: 'Your HMIS session has expired. Sign in to HMIS again.',
          type: 'error',
        });
      } else {
        showSnackbar({
          message: 'Could not delete the note. Please try again.',
          type: 'error',
        });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  if (isAuthErrorHmisDirect(error)) {
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <TextBold size="sm">Your HMIS session has expired.</TextBold>
          <TextRegular size="sm">
            Sign in to HMIS again to edit this note — it lives in Clarity, not in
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

  const disabled = formState.isSubmitting || isDeleting;

  return (
    <FormProvider {...methods}>
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <ControlledInput
            name="title"
            control={methods.control}
            label="Title"
            disabled={disabled}
          />
          <ControlledInput
            name="note"
            control={methods.control}
            label="Note"
            multiline
            disabled={disabled}
          />

          <TextButton
            regular
            title={formState.isSubmitting ? 'Saving…' : 'Save'}
            accessibilityHint="save the note"
            disabled={disabled}
            onPress={handleSubmit(onSubmit)}
          />
          <TextButton
            regular
            color={Colors.ERROR}
            title={isDeleting ? 'Deleting…' : 'Delete note'}
            accessibilityHint="delete the note in Clarity"
            disabled={disabled}
            onPress={onDelete}
          />
        </View>
      </MainScrollContainer>
    </FormProvider>
  );
}
