import { getOperationInfo } from './getOperationInfo';
import type { GraphQLResponse } from './types';

/**
 * Renders a mutation result's `OperationInfo` messages as one line of text.
 *
 * @param response - The full GraphQL response from a mutation.
 * @param operationName - Key in `response.data` holding the mutation result.
 * @returns The messages joined with `; `, or `null` when the result is not an
 *   `OperationInfo`.
 */
export function getOperationInfoAsString(
  response: GraphQLResponse,
  operationName: string,
): string | null {
  const operationInfo = getOperationInfo(response, operationName);

  if (!operationInfo) {
    return null;
  }

  return operationInfo.messages.map((message) => message.message).join('; ');
}
