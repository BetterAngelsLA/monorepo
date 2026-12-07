"""Acceptance tests for the viewport-bounded Locations map query.

Skeleton only: these are skipped until the GraphQL field exists. They are kept
here so the contract in docs/hmis-map-viewport-query.md is executable rather
than prose-only.
"""

import unittest

# TODO(#2772 follow-up): replace the class skip with real fixtures and imports
# once `hmisNoteLocationsInBounds` is implemented.
@unittest.skip("HMIS viewport location query is not implemented yet")
class HmisViewportLocationsTests(unittest.TestCase):
    def test_returns_only_pins_inside_bounds(self) -> None:
        self.fail("implement: pins inside the requested bbox are returned")

    def test_outside_count_reports_pins_outside_bounds(self) -> None:
        self.fail("implement: outsideCount counts pins the viewport omitted")

    def test_rejects_degenerate_bounds(self) -> None:
        self.fail("implement: invalid bbox returns ValidationError")

    def test_other_organizations_pins_are_invisible(self) -> None:
        self.fail("implement: organization scoping also applies to viewport")
