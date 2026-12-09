/**
 * Whether the preview may stop waiting for the bulk linkage read.
 *
 * A background refetch sets `loading` again; it must not flip every card back
 * to its own single-note request. Data already in the map is ready, and a
 * failed read is ready in the sense that the per-card fallback is the recovery.
 */
export function areLinkagesReady(args: {
  hasData: boolean;
  hasError: boolean;
  loading: boolean;
}): boolean {
  return args.hasData || args.hasError || !args.loading;
}
