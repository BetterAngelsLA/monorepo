import { Colors } from '@monorepo/expo/shared/static';
import {
  BottomActions,
  DiscardModal,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { useRef, useState } from 'react';
import { UseFormSetValue } from 'react-hook-form';
import { ScrollViewInstance, View } from 'react-native';
import { ServiceRequestTypeEnum, ViewNoteQuery } from '../../apollo';
import {
  MainScrollContainer,
  NoteTasks,
  RequestedProvidedServices,
} from '../../ui-components';
import DateAndTime from './DateAndTime';
import DeleteNote from './DeleteNote';
import Location from './Location';
import PublicNote from './PublicNote';
import Purpose from './Purpose';
import type { TNoteFormInputs } from './schema';
import Team from './Team';

// ── Props ───────────────────────────────────────────────────────────────

export interface NoteFormProps {
  /** Current form field values (from react-hook-form watch()). */
  form: TNoteFormInputs;
  /** react-hook-form setValue */
  setValue: UseFormSetValue<TNoteFormInputs>;
  /** Server query data (for location fallback + public note generation). */
  noteData?: ViewNoteQuery['note'] | null;
  /** Whether the form is creating or editing an interaction. */
  mode: 'create' | 'edit';
  /** Resolved client profile ID. */
  clientProfileId: string;
  /** Whether note is already submitted. */
  isSubmitted: boolean;
  /** Whether a save is in flight; disables both save actions. */
  isSaving?: boolean;
  /** Called when user cancels the form. */
  onCancel: () => void;
  /** Called to save as draft. */
  onSaveDraft: () => void;
  /** Called to submit. */
  onSubmit: () => void;
  /** Called when user confirms deletion (edit mode only). */
  onDelete?: () => Promise<void> | void;
}

type TExpandedField = 'purpose' | 'interactedAt' | 'location';

export default function NoteForm(props: NoteFormProps) {
  const {
    form,
    setValue,
    noteData,
    mode,
    clientProfileId,
    isSubmitted,
    isSaving = false,
    onCancel,
    onSaveDraft,
    onSubmit,
    onDelete,
  } = props;

  const isEditMode = mode === 'edit';

  const [expanded, setExpanded] = useState<TExpandedField | null>(null);
  const [errors, setErrors] = useState({
    purpose: false,
    location: false,
    date: false,
    time: false,
  });
  const scrollRef = useRef<ScrollViewInstance>(null);

  const toggleExpanded = (field: TExpandedField) => {
    setExpanded((current) => (current === field ? null : field));
  };

  const handleSubmit = () => {
    if (!form.location) {
      setErrors((prev) => ({ ...prev, location: true }));
      return;
    }
    if (Object.values(errors).some(Boolean)) {
      return;
    }
    onSubmit();
  };

  return (
    <View style={{ flex: 1 }}>
      <MainScrollContainer
        ref={scrollRef}
        bg={Colors.NEUTRAL_EXTRA_LIGHT}
        pt="sm"
      >
        <Purpose
          purpose={form.purpose}
          onPurposeChange={(v) => setValue('purpose', v, { shouldDirty: true })}
          expanded={expanded === 'purpose'}
          onToggle={() => toggleExpanded('purpose')}
          scrollRef={scrollRef}
        />
        <DateAndTime
          interactedAt={form.interactedAt}
          onInteractedAtChange={(v) =>
            setValue('interactedAt', v, { shouldDirty: true })
          }
          expanded={expanded === 'interactedAt'}
          onToggle={() => toggleExpanded('interactedAt')}
          scrollRef={scrollRef}
        />
        <Team
          teamId={form.teamId}
          onTeamChange={(v) => setValue('teamId', v, { shouldDirty: true })}
        />
        <Location
          point={
            form.location?.point
              ? form.location.point
              : noteData?.location?.point
          }
          address={noteData?.location?.address}
          onLocationChange={(v) =>
            setValue('location', v, { shouldDirty: true })
          }
          scrollRef={scrollRef}
          expanded={expanded === 'location'}
          onToggle={() => toggleExpanded('location')}
          errors={errors}
          setErrors={setErrors}
        />
        <RequestedProvidedServices
          scrollRef={scrollRef}
          services={form.providedServices}
          onServicesChange={(v) =>
            setValue('providedServices', v, { shouldDirty: true })
          }
          type={ServiceRequestTypeEnum.Provided}
        />
        <RequestedProvidedServices
          scrollRef={scrollRef}
          services={form.requestedServices}
          onServicesChange={(v) =>
            setValue('requestedServices', v, { shouldDirty: true })
          }
          type={ServiceRequestTypeEnum.Requested}
        />
        <NoteTasks
          clientProfileId={clientProfileId}
          scrollRef={scrollRef}
          tasks={form.tasks}
          teamId={form.teamId}
          isDraftMode
          onDraftTasksChange={(v) =>
            setValue('tasks', v, { shouldDirty: true })
          }
        />
        <PublicNote
          note={form.publicNote}
          onPublicNoteChange={(v) =>
            setValue('publicNote', v, { shouldDirty: true })
          }
          scrollRef={scrollRef}
          purpose={form.purpose}
          providedServices={noteData?.providedServices}
          requestedServices={noteData?.requestedServices}
        />
        {onDelete && <DeleteNote onDelete={onDelete} />}
      </MainScrollContainer>
      <BottomActions
        cancel={
          isEditMode ? (
            <DiscardModal
              title="Discard changes?"
              body="Any unsaved changes to this interaction will be lost."
              onDiscard={onCancel}
              button={
                <TextButton
                  fontSize="sm"
                  accessibilityHint="discards changes and goes back"
                  title="Cancel"
                />
              }
            />
          ) : (
            <DiscardModal
              title="Discard interaction?"
              body="All data in this interaction will be lost."
              onDiscard={onCancel}
              button={
                <TextButton
                  fontSize="sm"
                  accessibilityHint="discards interaction"
                  title="Cancel"
                />
              }
            />
          )
        }
        optionalAction={
          !isSubmitted && (
            <TextButton
              mr="sm"
              fontSize="sm"
              onPress={onSaveDraft}
              disabled={isSaving}
              accessibilityHint="saves the interaction as a draft"
              title="Save as Draft"
            />
          )
        }
        isLoading={isSaving}
        onSubmit={handleSubmit}
      />
    </View>
  );
}
