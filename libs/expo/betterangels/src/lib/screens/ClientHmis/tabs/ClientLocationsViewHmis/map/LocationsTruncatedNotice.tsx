import { LocationsNotice } from './LocationsNotice';

/** Shown when the server cap hid located notes. */
export function LocationsTruncatedNotice() {
  return (
    <LocationsNotice>
      Showing this client's most recent locations. Older pins may be missing.
    </LocationsNotice>
  );
}
