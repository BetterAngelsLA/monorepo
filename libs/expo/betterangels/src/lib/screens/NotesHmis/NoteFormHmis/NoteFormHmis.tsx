import { Spacings } from '@monorepo/expo/shared/static';
import {
  ControlledInput,
  DatePicker,
  Form,
  SingleSelect,
} from '@monorepo/expo/shared/ui-components';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { ServiceRequestTypeEnum } from '../../../apollo';
import { useClientProgramsHmis } from '../../../hmisDirect/hooks';
import { useModalScreen } from '../../../providers';
import { GirpNoteForm } from '../../../ui-components';
import LocationComponentHmis from '../LocationHmis';
import ProvidedServicesHmis from './ProvidedServicesHmis';
import RequestedServicesHmis from './RequestedServicesHmis';
import TasksHmis from './TasksHmis';
import { FORM_KEYS } from './constants';
import { TNoteFormInputsHmis, noteFormEmptyStateHmis } from './formSchema';
import {
  ClarityNoteBodyHmis,
  getClarityNoteBodyHmis,
} from '../NoteViewHmis/ClarityNoteBodyHmis';
import { FieldCardHmisNote } from './shared/FieldCardHmisNote';
import { renderValue } from './shared/renderValue';
import { TFormKeys } from './types';

type TProps = {
  /** The client's Clarity id — enrolled programs come straight from Clarity. */
  clientHmisId: string;
  disabled?: boolean;
  editing?: boolean;
};

export function NoteFormHmis(props: TProps) {
  const { clientHmisId, disabled, editing } = props;

  const {
    control,
    watch,
    setValue,
    clearErrors,
    getFieldState,
    formState: { errors, isSubmitting, submitCount },
  } = useFormContext<TNoteFormInputsHmis>();

  const { showModalScreen } = useModalScreen();
  const [expandedField, setExpandedField] = useState<TFormKeys | null>(null);
  const [enrollmentsError, setProgramsError] = useState<string | undefined>(
    undefined,
  );

  const titleValue = watch('title') || '';
  const refClientProgramValue = watch('refClientProgram') || '';
  const dateYmd = watch('date') || '';
  const noteValue = watch('note') || '';
  const noteBody = useMemo(
    () => getClarityNoteBodyHmis(noteValue),
    [noteValue],
  );
  const services = watch('services') || {};
  const tasks = watch('tasks') || [];

  const {
    data: clientProgramsResponse,
    isLoading: programsLoading,
    error: programEnrollmentError,
  } = useClientProgramsHmis(clientHmisId);

  // Clarity's enrollment ids are what the note carries as `refClientProgram`,
  // so they stay strings here and are never converted to numbers.
  //
  // Only programs that accept notes are offered: an enrollment into a program
  // with `enable_notes` off cannot carry one, so listing it would produce a
  // note Clarity has nowhere to file.
  const clientPrograms = useMemo(
    () =>
      (clientProgramsResponse?.items ?? [])
        .filter((item) => Boolean(item.program?.enable_notes))
        .map((item) => ({
          id: String(item.id),
          program: { name: item.program?.name ?? '' },
        })),
    [clientProgramsResponse],
  );

  // Counted from the offered options, not the raw enrollments: an enrollment
  // into a note-disabled program is not a choice, so it must not make the
  // picker look non-empty while it renders nothing.
  const totalPrograms = clientPrograms.length;

  const getProgramNameByEnrollmentId = useMemo(
    () => (enrollmentId: string) =>
      clientPrograms.find((enrollment) => enrollment.id === enrollmentId)
        ?.program.name,
    [clientPrograms],
  );

  const formDisabled = disabled || !!enrollmentsError || isSubmitting;

  useEffect(() => {
    if (editing) {
      return;
    }
    if (programsLoading) {
      // 0 programs is the initial value, not an answer, until the fetch lands.
      return;
    }
    if (programEnrollmentError) {
      setProgramsError('Sorry, something went wrong. Please try again.');
      return;
    }
    if (totalPrograms === 0) {
      setProgramsError('The user is not enrolled in any clientPrograms.');
      return;
    }
    setProgramsError(undefined);
  }, [programEnrollmentError, totalPrograms, programsLoading, editing]);

  useEffect(() => {
    if (editing) return;

    if (!refClientProgramValue || !clientPrograms?.length) {
      return;
    }
    const optionExists = clientPrograms.some(
      (p) => p.id === refClientProgramValue,
    );
    if (optionExists) {
      return;
    }
    const { isDirty, isTouched } = getFieldState('refClientProgram');
    const userHasInteracted = isDirty || isTouched || submitCount > 0;

    if (!userHasInteracted) {
      setValue('refClientProgram', '', {
        shouldDirty: false,
        shouldTouch: false,
        shouldValidate: false,
      });
      clearErrors('refClientProgram');
      return;
    }
    setValue('refClientProgram', '', {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  }, [
    clientPrograms,
    refClientProgramValue,
    setValue,
    clearErrors,
    getFieldState,
    submitCount,
    editing,
  ]);

  function handleGirpFormOpen() {
    if (formDisabled) {
      return;
    }
    if (expandedField === FORM_KEYS.note) {
      setExpandedField(null);
      return;
    }
    showModalScreen({
      presentation: 'card',
      title: 'Note',
      renderContent: ({ close }) => (
        <GirpNoteForm
          note={noteValue}
          disabled={formDisabled}
          purpose={titleValue}
          providedServices={
            services[ServiceRequestTypeEnum.Provided]?.serviceRequests || []
          }
          requestedServices={
            services[ServiceRequestTypeEnum.Requested]?.serviceRequests || []
          }
          onDone={(newNote) => {
            setValue('note', newNote, {
              shouldDirty: true,
              shouldValidate: true,
              shouldTouch: true,
            });

            close();
          }}
        />
      ),
    });
  }

  function toggleFieldExpanded(key: TFormKeys) {
    if (formDisabled) {
      return;
    }
    const value = key === expandedField ? null : key;
    setExpandedField(value);
  }

  const hideProgram =
    !!refClientProgramValue &&
    !getProgramNameByEnrollmentId(refClientProgramValue);

  return (
    <Form style={{ gap: Spacings.xs }}>
      <FieldCardHmisNote
        required
        disabled={formDisabled}
        title="Title"
        value={titleValue}
        actionName="Add Title"
        onPress={() => toggleFieldExpanded(FORM_KEYS.title)}
        expanded={expandedField === FORM_KEYS.title}
        error={errors.title?.message}
      >
        <ControlledInput
          name="title"
          required
          control={control}
          disabled={formDisabled}
          placeholder="Enter title"
          onDelete={() => {
            setValue('title', noteFormEmptyStateHmis.title, {
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
        />
      </FieldCardHmisNote>

      <LocationComponentHmis
        error={errors.location?.message}
        editing={!!editing}
        expanded={expandedField === FORM_KEYS.location}
        setExpanded={setExpandedField}
      />

      <FieldCardHmisNote
        required
        disabled={formDisabled}
        title="Date"
        value={renderValue({ value: dateYmd })}
        actionName="Add Date"
        onPress={() => toggleFieldExpanded(FORM_KEYS.date)}
        expanded={expandedField === FORM_KEYS.date}
        error={errors.date?.message}
      >
        <DatePicker
          name="date"
          control={control}
          type="numeric"
          placeholder="Enter date"
          disabled={formDisabled}
        />
      </FieldCardHmisNote>

      <ProvidedServicesHmis
        services={
          services[ServiceRequestTypeEnum.Provided]?.serviceRequests || []
        }
      />
      <RequestedServicesHmis
        services={
          services[ServiceRequestTypeEnum.Requested]?.serviceRequests || []
        }
      />

      {!hideProgram && (
        <FieldCardHmisNote
          disabled={formDisabled || !clientPrograms?.length}
          loading={programsLoading}
          title="Program"
          value={getProgramNameByEnrollmentId(refClientProgramValue) || ''}
          actionName="Add Program"
          onPress={() => toggleFieldExpanded(FORM_KEYS.refClientProgram)}
          expanded={expandedField === FORM_KEYS.refClientProgram}
          error={errors.refClientProgram?.message || enrollmentsError}
        >
          <Controller
            name="refClientProgram"
            control={control}
            render={({ field: { value, onChange } }) => {
              return (
                <SingleSelect
                  disabled={formDisabled || !clientPrograms?.length}
                  maxRadioItems={0}
                  placeholder="Select a program"
                  selectedValue={value}
                  items={(clientPrograms || []).map(({ id, program }) => {
                    return {
                      // FIX 2: Use fallback string instead of '!' assertion
                      value: id || '',
                      displayValue: program?.name || `Program ${id}`,
                    };
                  })}
                  onChange={onChange}
                />
              );
            }}
          />
        </FieldCardHmisNote>
      )}

      <FieldCardHmisNote
        required
        disabled={formDisabled}
        title="Note"
        value={
          noteBody.hasContent ? (
            <ClarityNoteBodyHmis
              safeHtml={noteBody.safeHtml}
              hasContent={noteBody.hasContent}
            />
          ) : undefined
        }
        actionName="Add Note"
        onPress={handleGirpFormOpen}
        expanded={false}
        error={errors.note?.message}
      />

      {/* --- TASK SECTION --- */}
      <TasksHmis tasks={tasks} />
    </Form>
  );
}
