import { ApolloLink, Observable } from '@apollo/client';
import { formatDataForLog, formatResponseForLog } from '../../common/apiDebug';

/**
 * Variables that must never reach the console.
 *
 * `hmisSessionLink` takes the device's Clarity `Cookie` header — a bearer-
 * equivalent secret — as a variable, so the generic logger would print a live
 * HMIS session in any build with `EXPO_PUBLIC_API_DEBUG` on.
 */
const REDACTED_VARIABLES = new Set(['cookies']);

export const redactVariables = (
  variables: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined => {
  if (!variables) return variables;

  return Object.fromEntries(
    Object.entries(variables).map(([key, value]) =>
      REDACTED_VARIABLES.has(key) ? [key, '[redacted]'] : [key, value],
    ),
  );
};

export const loggerLink = new ApolloLink(
  (operation: ApolloLink.Operation, forward) => {
    const operationName = operation.operationName || '(anonymous)';

    console.log(
      '[GraphQL req]',
      operationName,
      formatDataForLog(
        operation.variables && Object.keys(operation.variables).length > 0
          ? redactVariables(operation.variables)
          : '',
      ),
    );

    // If there’s no next link, just return an empty observable
    if (!forward) {
      return new Observable<ApolloLink.Result>((observer) => {
        observer.complete();
      });
    }

    return new Observable<ApolloLink.Result>((observer) => {
      const subscription = forward(operation).subscribe({
        next: (result) => {
          console.log(
            '[GraphQL resp]',
            operationName,
            formatResponseForLog(result),
          );
          observer.next(result);
        },
        error: (error) => {
          console.error(
            '[GraphQL error]',
            operationName,
            formatDataForLog(error),
          );
          observer.error(error);
        },
        complete: observer.complete.bind(observer),
      });

      // Cleanup
      return () => {
        if (subscription) {
          subscription.unsubscribe();
        }
      };
    });
  },
);
