type TOperationInfoPayload =
  { __typename?: string; messages?: { message: string }[] } | null | undefined;

/** GraphQL mutations can report a handled failure as `OperationInfo`. */
export function throwOnOperationInfoHmis(
  payload: TOperationInfoPayload,
  fallback: string,
): void {
  if (payload?.__typename === 'OperationInfo') {
    throw new Error(payload.messages?.[0]?.message || fallback);
  }
}
