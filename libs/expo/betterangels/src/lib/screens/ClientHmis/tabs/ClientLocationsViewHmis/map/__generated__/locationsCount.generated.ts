import type * as Types from '@monorepo/ba-platform/types';

import type { DateString, DateTimeString, PhoneNumberString, TimeString, UUIDString } from '@monorepo/shared/scalars';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type HmisNoteLocationsCountQueryVariables = Types.Exact<{
  clientHmisId: Types.Scalars['String']['input'];
}>;


export type HmisNoteLocationsCountQuery = { __typename: 'Query', hmisNoteLocationsCount: number };


export const HmisNoteLocationsCountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HmisNoteLocationsCount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"clientHmisId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hmisNoteLocationsCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"clientHmisId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"clientHmisId"}}}]}]}}]} as unknown as DocumentNode<HmisNoteLocationsCountQuery, HmisNoteLocationsCountQueryVariables>;