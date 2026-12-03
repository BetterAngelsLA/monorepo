import { ComponentType } from 'react';
import { z } from 'zod';
import { HmisClientProfileType } from '../../apollo';
import { formConfigHmis } from './basicForms/config';

export type TSectionConfig<TSchema extends z.ZodTypeAny> = {
  title: string;
  Form: ComponentType;
  schema: TSchema;
  // Optional “output schema” that takes the form input type (TInput)
  // and returns a value that is safe to send to the API.
  schemaOutput?: {
    // Each section validates its own shape; this only promises an object. The
    // edit screen narrows it where it hands the values to the payload builder,
    // which drops the BetterAngels-only fields Clarity must not receive.
    parse: (input: z.input<TSchema>) => object;
  };
  // RHF default values — same type as the schema input.
  emptyState: z.input<TSchema>;
  // Maps the GraphQL client profile into form values (same as schema input type).
  dataMapper: (client: HmisClientProfileType) => z.input<TSchema>;
};

export type TFormSectionKeyHmis = keyof typeof formConfigHmis;

export type TSectionConfigRecord = TSectionConfig<z.ZodTypeAny>;
