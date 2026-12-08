type TProgramVisibilityArgs = {
  programsLoading: boolean;
  programsError: unknown;
  totalPrograms: number;
  refClientProgramValue: string;
};

/**
 * Hide Program only after a successful, empty enrollment read. While loading
 * the card owns its loading state; on error it owns the retry state.
 */
export function shouldHideProgramHmis({
  programsLoading,
  programsError,
  totalPrograms,
  refClientProgramValue,
}: TProgramVisibilityArgs): boolean {
  return (
    !programsLoading &&
    !programsError &&
    totalPrograms === 0 &&
    !refClientProgramValue
  );
}
