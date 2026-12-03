import { OperationMessageKind } from '../__generated__/types';
import { getOperationInfoAsString } from './getOperationInfoAsString';
import type { GraphQLResponse } from './types';

function opInfoResponse(
  ...messages: Array<{ kind: OperationMessageKind; message?: string }>
): GraphQLResponse {
  return {
    data: {
      defaultOperationName: {
        __typename: 'OperationInfo',
        messages: messages.map((m) => ({
          __typename: 'OperationMessage' as const,
          kind: m.kind,
          message: m.message ?? '',
        })),
      },
    },
  };
}

const successResponse: GraphQLResponse = {
  data: {
    defaultOperationName: { __typename: 'HmisProfileType', id: '1' },
  },
};

describe('getOperationInfoAsString', () => {
  it('joins every message with "; "', () => {
    const response = opInfoResponse(
      { kind: OperationMessageKind.Permission, message: 'permission denied' },
      { kind: OperationMessageKind.Error, message: 'also denied' },
    );

    expect(getOperationInfoAsString(response, 'defaultOperationName')).toBe(
      'permission denied; also denied',
    );
  });

  it('returns a single message unchanged', () => {
    const response = opInfoResponse({
      kind: OperationMessageKind.Error,
      message: 'only message',
    });

    expect(getOperationInfoAsString(response, 'defaultOperationName')).toBe(
      'only message',
    );
  });

  it('returns null when the result is not an OperationInfo', () => {
    expect(
      getOperationInfoAsString(successResponse, 'defaultOperationName'),
    ).toBeNull();
  });

  it('returns null when the response has no data', () => {
    expect(getOperationInfoAsString({}, 'defaultOperationName')).toBeNull();
  });
});
