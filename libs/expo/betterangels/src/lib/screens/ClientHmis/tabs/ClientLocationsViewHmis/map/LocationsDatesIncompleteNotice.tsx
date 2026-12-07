import { LocationsNotice } from './LocationsNotice';

/** Shown when all pins are drawn but Clarity's notes page hid some dates. */
export function LocationsDatesIncompleteNotice() {
  return (
    <LocationsNotice>
      Some pins have no date because Clarity has more notes than were loaded.
    </LocationsNotice>
  );
}
