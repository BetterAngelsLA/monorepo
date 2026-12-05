import { format } from 'date-fns';
import { z } from 'zod';
import { HmisDobQualityEnum, HmisVeteranStatusEnum } from '../../../../apollo';

export type TPersonalInfoFormSchema = z.input<typeof PersonalInfoFormSchema>;

export const personalInfoFormEmptyState: TPersonalInfoFormSchema = {
  veteran: '',
  birthDate: null,
  dobQuality: '',
};

export const PersonalInfoFormSchema = z.object({
  birthDate: z.coerce
    .date()
    .nullable()
    .refine(
      (date) => {
        if (!date) return true;
        return !Number.isNaN(date.getTime());
      },
      {
        message: 'Date is invalid.',
      },
    ),
  dobQuality: z.enum(HmisDobQualityEnum).or(z.literal('')),
  veteran: z.enum(HmisVeteranStatusEnum).or(z.literal('')),
});

export const PersonalInfoFormSchemaOut = PersonalInfoFormSchema.transform(
  ({ birthDate, dobQuality, veteran }) => {
    const formattedDob =
      birthDate instanceof Date && !Number.isNaN(birthDate.getTime())
        ? format(birthDate, 'yyyy-MM-dd')
        : null;

    return {
      birthDate: formattedDob,
      dobQuality: dobQuality === '' ? null : dobQuality,
      veteran: veteran === '' ? null : veteran,
    };
  },
);
