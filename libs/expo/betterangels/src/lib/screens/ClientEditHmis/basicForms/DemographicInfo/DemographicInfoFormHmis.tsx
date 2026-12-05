import {
  ControlledInput,
  Form,
  Input,
  MultiSelect_V2,
} from '@monorepo/expo/shared/ui-components';
import { Controller, useFormContext } from 'react-hook-form';
import { HmisGenderEnum, HmisRaceEnum } from '../../../../apollo';
import { enumGenderHmis, enumRaceHmis } from '../../../../static';
import {
  TDemographicInfoFormSchema,
  demographicInfoFormEmptyState as emptyState,
} from './formSchema';

export function DemographicInfoFormHmis() {
  const {
    control,
    watch,
    trigger,
    setValue,
    formState: { errors, isSubmitting, dirtyFields, isSubmitted },
  } = useFormContext<TDemographicInfoFormSchema>();

  const genderValues = watch('gender') || [];
  const raceValues = watch('raceEthnicity') || [];

  return (
    <Form>
      <Form.Field title="Gender">
        <MultiSelect_V2
          options={Object.entries(enumGenderHmis).map(([key, value]) => ({
            id: key as HmisGenderEnum,
            label: value,
          }))}
          selected={genderValues.map((val) => ({
            id: val,
            label: enumGenderHmis[val],
          }))}
          onChange={(selected) => {
            const selectedEnums = selected.map((item) => item.id);

            setValue('gender', selectedEnums);
            // Re-run schema to revalidate gender/text combo error
            trigger(['gender', 'genderIdentityText']);
          }}
          valueKey="id"
          labelKey="label"
        />
      </Form.Field>

      <Form.Field title="Different Identity Text">
        <Controller
          name="genderIdentityText"
          control={control}
          render={({ field: { value, onChange } }) => (
            <Input
              onChangeText={(next) => {
                onChange(next);
                // Re-run schema to revalidate gender/text combo error
                trigger(['gender', 'genderIdentityText']);
              }}
              value={value}
              disabled={isSubmitting}
              placeholder="Enter gender identity text"
              errorMessage={
                dirtyFields.genderIdentityText ||
                dirtyFields.gender ||
                isSubmitted
                  ? errors.genderIdentityText?.message
                  : undefined
              }
              onDelete={() => {
                setValue('genderIdentityText', emptyState.genderIdentityText);
                trigger(['gender', 'genderIdentityText']);
              }}
            />
          )}
        />
      </Form.Field>

      <Form.Field title="Race and Ethnicity">
        <MultiSelect_V2
          options={Object.entries(enumRaceHmis).map(([key, value]) => ({
            id: key as HmisRaceEnum,
            label: value,
          }))}
          selected={raceValues.map((val) => ({
            id: val,
            label: enumRaceHmis[val],
          }))}
          onChange={(selected) => {
            const selectedEnums = selected.map((item) => item.id);

            setValue('raceEthnicity', selectedEnums);
          }}
          valueKey="id"
          labelKey="label"
        />
      </Form.Field>

      <Form.Field title="Additional Race and Ethnicity Detail">
        <ControlledInput
          name="additionalRaceEthnicityDetail"
          control={control}
          disabled={isSubmitting}
          placeholder="Enter additional race and ethnicity detail"
          onDelete={() => {
            setValue(
              'additionalRaceEthnicityDetail',
              emptyState.additionalRaceEthnicityDetail,
            );
          }}
          errorMessage={errors.additionalRaceEthnicityDetail?.message}
        />
      </Form.Field>
    </Form>
  );
}
