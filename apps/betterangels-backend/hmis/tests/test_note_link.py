from typing import Any, Dict
from unittest import mock

import django.db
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

    def test_a_note_linked_to_another_client_is_rejected(self) -> None:
        """A retry must not hand back a note that belongs to someone else."""
        other_client = HmisClientProfile.objects.create(
            hmis_id="456",
            unique_identifier="UNIQ-456",
            created_by=self.org_1_case_manager_1,
        )
        self._link("note-2")

        response = self._create_hmis_note_fixture({"hmisId": "note-2", "hmisClientProfileId": str(other_client.pk)})

        payload = response["data"]["createHmisNote"]

        self.assertEqual(payload["messages"][0]["message"], "Note is linked to a different client")

    def test_a_note_id_over_the_column_length_is_rejected(self) -> None:
        response = self._create_hmis_note_fixture(
            {"hmisId": "9" * 51, "hmisClientProfileId": str(self.client_profile.pk)}
        )

        payload = response["data"]["createHmisNote"]

        self.assertEqual(payload["messages"][0]["message"], "Note hmis_id is too long")

    def test_the_race_re_read_returns_the_existing_row(self) -> None:
        first = self._link("note-race-3")

        # Force the lookup to miss, so the code takes the create path and meets
        # the already-written row through the IntegrityError branch.
        with (
            mock.patch(
                "hmis.schema.HmisNote.objects.filter",
                side_effect=[mock.Mock(first=lambda: None), HmisNote.objects.filter(hmis_id="note-race-3")],
            ),
            mock.patch("hmis.schema.resolvers.create", side_effect=django.db.IntegrityError("duplicate key")),
        ):
            second = self._link("note-race-3")

        self.assertEqual(second["data"]["createHmisNote"]["id"], first["data"]["createHmisNote"]["id"])
