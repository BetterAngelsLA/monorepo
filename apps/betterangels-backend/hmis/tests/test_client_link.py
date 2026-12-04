from typing import Any, Dict

from django.test import override_settings

from hmis.models import HmisClientProfile
from hmis.tests.utils import HmisClientProfileBaseTestCase


@override_settings(HMIS_HOST="example.com", HMIS_REST_URL="https://example.com")
class HmisClientProfileLinkTests(HmisClientProfileBaseTestCase):
    """The create mutation only links a client Clarity already owns.

    The device performs the Clarity write; this endpoint stores the two ids that
    let notes, tasks and service requests attach to that client. So there is no
    outbound call to make and nothing to validate but the identifiers.
    """

    def setUp(self) -> None:
        super().setUp()

        # `IsHmisAuthenticated` requires both: a Django user and the HMIS flag.
        self.graphql_client.force_login(self.org_1_case_manager_1)

    def _link(self, variables: Dict[str, Any]) -> Dict[str, Any]:
        return self._create_hmis_client_profile_fixture(variables)

    def test_links_the_client_clarity_created(self) -> None:
        response = self._link({"hmisId": "9001", "uniqueIdentifier": "UNIQ-9001"})

        payload = response["data"]["createHmisClientProfile"]

        self.assertEqual(payload["hmisId"], "9001")
        self.assertEqual(payload["uniqueIdentifier"], "UNIQ-9001")
        self.assertEqual(payload["createdBy"]["id"], str(self.org_1_case_manager_1.pk))

        # The response alone cannot tell a real link from an unsaved model.
        row = HmisClientProfile.objects.get()
        self.assertEqual(row.hmis_id, "9001")
        self.assertEqual(row.unique_identifier, "UNIQ-9001")
        self.assertEqual(row.created_by_id, self.org_1_case_manager_1.pk)

    def test_an_empty_hmis_id_is_rejected(self) -> None:
        response = self._link({"hmisId": "   ", "uniqueIdentifier": "UNIQ-1"})

        payload = response["data"]["createHmisClientProfile"]

        self.assertEqual(payload["messages"][0]["message"], "Missing Client hmis_id")
        self.assertFalse(HmisClientProfile.objects.exists())

    def test_an_empty_unique_identifier_is_rejected(self) -> None:
        """Both columns are unique and non-null.

        An empty identifier let the first client through and failed every
        client after it with an IntegrityError, so it is rejected up front.
        """
        response = self._link({"hmisId": "9002", "uniqueIdentifier": "  "})

        payload = response["data"]["createHmisClientProfile"]

        self.assertEqual(payload["messages"][0]["message"], "Missing Client unique_identifier")
        self.assertFalse(HmisClientProfile.objects.exists())

    def test_linking_the_same_client_twice_returns_the_first_row(self) -> None:
        """A retry after a partial failure must not create a second client."""
        first = self._link({"hmisId": "9003", "uniqueIdentifier": "UNIQ-9003"})
        second = self._link({"hmisId": "9003", "uniqueIdentifier": "UNIQ-9003"})

        self.assertEqual(
            second["data"]["createHmisClientProfile"]["id"],
            first["data"]["createHmisClientProfile"]["id"],
        )
        self.assertEqual(HmisClientProfile.objects.filter(hmis_id="9003").count(), 1)

    def test_a_link_with_its_own_row_is_not_blocked_by_a_stale_identifier(
        self,
    ) -> None:
        """`hmisId` wins over a colliding identifier.

        The retrying client has the *higher* id, so a combined lookup ordered by
        id matches the other client's row first — which was the bug.
        """
        self._link({"hmisId": "9006", "uniqueIdentifier": "UNIQ-FIRST"})
        self._link({"hmisId": "9007", "uniqueIdentifier": "UNIQ-SECOND"})

        # 9007 (created second, higher id) retries with the identifier that
        # belongs to 9006's row.
        response = self._link({"hmisId": "9007", "uniqueIdentifier": "UNIQ-FIRST"})

        payload = response["data"]["createHmisClientProfile"]

        self.assertEqual(payload["hmisId"], "9007")
        self.assertEqual(HmisClientProfile.objects.filter(hmis_id="9007").count(), 1)

    def test_an_identifier_belonging_to_another_client_is_rejected(self) -> None:
        """A reused identifier must not point this client at another's data."""
        self._link({"hmisId": "9004", "uniqueIdentifier": "UNIQ-SHARED"})

        response = self._link({"hmisId": "9005", "uniqueIdentifier": "UNIQ-SHARED"})

        payload = response["data"]["createHmisClientProfile"]

        self.assertEqual(payload["messages"][0]["message"], "Client identifier already linked")
        self.assertFalse(HmisClientProfile.objects.filter(hmis_id="9005").exists())
