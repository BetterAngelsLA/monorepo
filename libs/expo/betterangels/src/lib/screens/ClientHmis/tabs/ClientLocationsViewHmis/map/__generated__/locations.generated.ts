import type * as Types from '@monorepo/ba-platform/types';

import type { DateString, DateTimeString, PhoneNumberString, TimeString, UUIDString } from '@monorepo/shared/scalars';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type HmisNoteLocationsQueryVariables = Types.Exact<{
  clientHmisId: Types.Scalars['String']['input'];
}>;


export type HmisNoteLocationsQuery = { __typename: 'Query', hmisNoteLocationsCount: number, hmisNoteLocations: Array<{ __typename: 'HmisNoteLocationType', noteHmisId: string, location?: { __typename: 'LocationType', point: any, address?: { __typename: 'AddressType', street?: string | null } | null } | null }> };


export const HmisNoteLocationsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"HmisNoteLocations"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"clientHmisId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hmisNoteLocationsCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"clientHmisId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"clientHmisId"}}}]},{"kind":"Field","name":{"kind":"Name","value":"hmisNoteLocations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"clientHmisId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"clientHmisId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"noteHmisId"}},{"kind":"Field","name":{"kind":"Name","value":"location"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"point"}},{"kind":"Field","name":{"kind":"Name","value":"address"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"street"}}]}}]}}]}}]}}]} as unknown as DocumentNode<HmisNoteLocationsQuery, HmisNoteLocationsQueryVariables>;