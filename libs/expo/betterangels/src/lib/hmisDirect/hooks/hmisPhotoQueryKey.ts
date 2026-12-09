import { HMIS_QUERY_KEY_ROOT } from '../api/constants';

/** Shared cache entry for the authenticated photo request headers. */
export const HMIS_PHOTO_HEADERS_QUERY_KEY = [
  HMIS_QUERY_KEY_ROOT,
  'photoHeaders',
] as const;
