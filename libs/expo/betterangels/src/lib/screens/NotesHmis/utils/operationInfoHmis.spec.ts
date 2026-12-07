import { describe, expect, it } from 'vitest';
import { throwOnOperationInfoHmis } from './operationInfoHmis';

describe('throwOnOperationInfoHmis', () => {
  it('turns a handled GraphQL failure into a rejection', () => {
    expect(() =>
      throwOnOperationInfoHmis(
        { __typename: 'OperationInfo', messages: [{ message: 'nope' }] },
        'fallback',
      ),
    ).toThrow('nope');
  });

  it('uses the fallback when OperationInfo has no message', () => {
    expect(() =>
      throwOnOperationInfoHmis(
        { __typename: 'OperationInfo', messages: [] },
        'fallback',
      ),
    ).toThrow('fallback');
  });

  it('leaves a successful payload alone', () => {
    expect(() =>
      throwOnOperationInfoHmis({ __typename: 'TaskType' }, 'fallback'),
    ).not.toThrow();
  });
});
