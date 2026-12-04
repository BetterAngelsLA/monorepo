from typing import Any, Dict

from django.test import override_settings

from hmis.models import HmisClientProfile, HmisNote
from hmis.tests.utils import HmisNoteBaseTestCase


@override_settings(HMIS_HOST="example.com", HMIS_REST_URL="https://example.com")
class HmisNoteLinkTests(HmisNoteBaseTestCase):
    """Linking a note is retried with the same Clarity id, so it is idempotent.

    The device creates the note in Clarity and then attaches a location, tasks
    and services here. If one of those fails, the whole flow re-runs — and a
    second row for the same Clarity note would either collide or duplicate it.
    """

    def setUp(self) -> None:
        super().setUp()

        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.client_profile = HmisClientProfile.objects.create(
            hmis_id="123",
            unique_identifier="UNIQ-123",
            created_by=self.org_1_case_manager_1,
        )

    def _link(self, hmis_id: str) -> Dict[str, Any]:
        return self._create_hmis_note_fixture({"hmisId": hmis_id, "hmisClientProfileId": str(self.client_profile.pk)})

    def test_linking_the_same_note_twice_returns_the_first_row(self) -> None:
        first = self._link("note-1")
        second = self._link("note-1")

        self.assertEqual(
            second["data"]["createHmisNote"]["id"],
            first["data"]["createHmisNote"]["id"],
        )
        self.assertEqual(HmisNote.objects.filter(hmis_id="note-1").count(), 1)
