"""The note linkage endpoints: what we own about a note Clarity owns."""

from typing import Any, Dict
from unittest.mock import patch

from model_bakery import baker

from common.tests.utils import GraphQLBaseTestCase
from hmis.models import HmisNoteLocation, HmisNoteServiceRequest
from notes.enums import ServiceRequestTypeEnum
from notes.models import ServiceRequest
from tasks.models import Task

NOTE_HMIS_ID = "418"
CLIENT_HMIS_ID = "1"


class HmisNoteLinkApiTestCase(GraphQLBaseTestCase):
    """Endpoints that write linkages, with no note row anywhere.

    These exercise the point of the design: a note that exists only in Clarity
    can carry a location, services and tasks, and nothing has to be created
    first.
    """

    def setUp(self) -> None:
        super().setUp()
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self._setup_hmis_session()

    # -- helpers -----------------------------------------------------------
    def _upsert_location(self, point: list[float]) -> Dict[str, Any]:
        return self.execute_graphql(
            """
            mutation ($data: HmisNoteLocationInput!) {
                upsertHmisNoteLocation(data: $data) {
                    __typename
                    ... on LocationType { id point }
                    ... on OperationInfo { messages { message } }
                }
            }
            """,
            {
                "data": {
                    "clientHmisId": CLIENT_HMIS_ID,
                    "noteHmisId": NOTE_HMIS_ID,
                    "location": {
                        "point": point,
                        "address": {
                            "formattedAddress": "123 Main St",
                            "addressComponents": "[]",
                        },
                    },
                }
            },
        )

    def _unlink(self) -> Dict[str, Any]:
        return self.execute_graphql(
            """
            mutation ($data: HmisNoteLinkInput!) {
                unlinkHmisNote(data: $data) { ... on DeletedObjectType { id } }
            }
            """,
            {"data": {"clientHmisId": CLIENT_HMIS_ID, "noteHmisId": NOTE_HMIS_ID}},
        )

    def _linkages(self, note_hmis_id: str = NOTE_HMIS_ID) -> Dict[str, Any]:
        return self.execute_graphql(
            """
            query ($clientHmisId: String!, $noteHmisId: String!) {
                hmisNoteLinkages(clientHmisId: $clientHmisId, noteHmisId: $noteHmisId) {
                    location { id point }
                    providedServices { id }
                    requestedServices { id }
                    tasks { id summary organization { id } createdBy { id } }
                }
            }
            """,
            {"clientHmisId": CLIENT_HMIS_ID, "noteHmisId": note_hmis_id},
        )

    # -- location ----------------------------------------------------------
    def test_saving_a_location_twice_moves_it_rather_than_duplicating(self) -> None:
        first = self._upsert_location([-118.25, 34.05])
        self.assertNotIn("errors", first)

        second = self._upsert_location([-118.30, 34.10])
        self.assertNotIn("errors", second)

        self.assertEqual(HmisNoteLocation.objects.count(), 1)
        link = HmisNoteLocation.objects.get()

        self.assertEqual(link.note_hmis_id, NOTE_HMIS_ID)
        self.assertEqual(link.client_hmis_id, CLIENT_HMIS_ID)
        self.assertEqual(link.organization_id, self.org_1.id)
        self.assertIsNotNone(link.location)
        self.assertEqual(link.location.point.x, -118.30)  # type: ignore[union-attr]

    def test_a_location_can_be_removed_without_touching_the_note(self) -> None:
        self._upsert_location([-118.25, 34.05])

        response = self.execute_graphql(
            """
            mutation ($data: HmisNoteLinkInput!) {
                deleteHmisNoteLocation(data: $data) { ... on DeletedObjectType { id } }
            }
            """,
            {"data": {"clientHmisId": CLIENT_HMIS_ID, "noteHmisId": NOTE_HMIS_ID}},
        )

        self.assertNotIn("errors", response)
        self.assertFalse(HmisNoteLocation.objects.exists())

    # -- services ----------------------------------------------------------
    def test_recording_a_service_links_it_without_a_note_row(self) -> None:
        response = self.execute_graphql(
            """
            mutation ($data: CreateHmisNoteServiceRequestInput!) {
                createHmisNoteServiceRequest(data: $data) { ... on ServiceRequestType { id } }
            }
            """,
            {
                "data": {
                    "clientHmisId": CLIENT_HMIS_ID,
                    "noteHmisId": NOTE_HMIS_ID,
                    "serviceOther": "Water bottles",
                    "serviceRequestType": "PROVIDED",
                }
            },
        )

        self.assertNotIn("errors", response)
        service_request_id = response["data"]["createHmisNoteServiceRequest"]["id"]

        link = HmisNoteServiceRequest.objects.get(note_hmis_id=NOTE_HMIS_ID)
        self.assertEqual(link.organization_id, self.org_1.id)
        self.assertEqual(str(link.service_request_id), service_request_id)
        self.assertEqual(link.service_request_type, ServiceRequestTypeEnum.PROVIDED)

    def test_removing_a_service_keeps_the_service_itself(self) -> None:
        service_request = baker.make(ServiceRequest)
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=service_request,
            service_request_type=ServiceRequestTypeEnum.REQUESTED,
            organization=self.org_1,
        )

        response = self.execute_graphql(
            """
            mutation ($data: RemoveHmisNoteServiceRequestInput!) {
                removeHmisNoteServiceRequest(data: $data) { ... on DeletedObjectType { id } }
            }
            """,
            {
                "data": {
                    "clientHmisId": CLIENT_HMIS_ID,
                    "noteHmisId": NOTE_HMIS_ID,
                    "serviceRequestId": str(service_request.pk),
                }
            },
        )

        self.assertNotIn("errors", response)
        self.assertFalse(HmisNoteServiceRequest.objects.exists())
        # The record is about the client, not about the note's lifecycle.
        self.assertTrue(ServiceRequest.objects.filter(pk=service_request.pk).exists())

    def test_removing_a_service_without_a_client_id_still_works(self) -> None:
        """Older app builds omit clientHmisId; the note + org still scope it."""
        service_request = baker.make(ServiceRequest)
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=service_request,
            service_request_type=ServiceRequestTypeEnum.REQUESTED,
            organization=self.org_1,
        )

        response = self.execute_graphql(
            """
            mutation ($data: RemoveHmisNoteServiceRequestInput!) {
                removeHmisNoteServiceRequest(data: $data) { ... on DeletedObjectType { id } }
            }
            """,
            {
                "data": {
                    "noteHmisId": NOTE_HMIS_ID,
                    "serviceRequestId": str(service_request.pk),
                }
            },
        )

        self.assertNotIn("errors", response)
        self.assertFalse(HmisNoteServiceRequest.objects.exists())

    # -- unlinking a note that is going away -------------------------------
    def test_unlinking_a_note_drops_our_linkages_and_its_tasks(self) -> None:
        self._upsert_location([-118.25, 34.05])
        service_request = baker.make(ServiceRequest)
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=service_request,
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_1,
        )
        task = baker.make(
            Task,
            hmis_note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            organization=self.org_1,
            created_by=self.org_1_case_manager_1,
        )
        other_note_task = baker.make(
            Task,
            hmis_note_hmis_id="999",
            client_hmis_id=CLIENT_HMIS_ID,
            organization=self.org_1,
            created_by=self.org_1_case_manager_1,
        )

        response = self._unlink()

        self.assertNotIn("errors", response)
        self.assertFalse(HmisNoteLocation.objects.exists())
        self.assertFalse(HmisNoteServiceRequest.objects.exists())
        self.assertFalse(Task.objects.filter(pk=task.pk).exists())
        # Another note's task is not ours to delete.
        self.assertTrue(Task.objects.filter(pk=other_note_task.pk).exists())
        # The service request outlives the note, as it did before.
        self.assertTrue(ServiceRequest.objects.filter(pk=service_request.pk).exists())

    # -- reading -----------------------------------------------------------
    def test_linkages_returns_the_attachments_we_hold(self) -> None:
        self._upsert_location([-118.25, 34.05])
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=baker.make(ServiceRequest),
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_1,
        )
        baker.make(
            Task,
            hmis_note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            organization=self.org_1,
            created_by=self.org_1_case_manager_1,
            summary="check in",
        )

        response = self._linkages()
        self.assertNotIn("errors", response)

        linkages = response["data"]["hmisNoteLinkages"]
        self.assertIsNotNone(linkages["location"])
        self.assertEqual(len(linkages["providedServices"]), 1)
        self.assertEqual(linkages["requestedServices"], [])
        self.assertEqual([t["summary"] for t in linkages["tasks"]], ["check in"])

    def test_locations_are_listed_for_one_client_only(self) -> None:
        """The map asks for one client's notes, so another client's stay out."""
        self._upsert_location([-118.25, 34.05])
        HmisNoteLocation.objects.create(
            note_hmis_id="777",
            client_hmis_id="2",
            location=HmisNoteLocation.objects.get().location,
            created_by=self.org_1_case_manager_1,
            organization=self.org_1,
        )

        response = self.execute_graphql(
            """
            query ($clientHmisId: String!) {
                hmisNoteLocations(clientHmisId: $clientHmisId) {
                    noteHmisId
                    location { point }
                }
            }
            """,
            {"clientHmisId": CLIENT_HMIS_ID},
        )

        self.assertNotIn("errors", response)
        locations = response["data"]["hmisNoteLocations"]
        self.assertEqual([loc["noteHmisId"] for loc in locations], [NOTE_HMIS_ID])
        self.assertIsNotNone(locations[0]["location"]["point"])

    def test_the_location_query_is_capped_and_reports_the_full_count(self) -> None:
        for index in range(3):
            baker.make(
                HmisNoteLocation,
                organization=self.org_1,
                client_hmis_id="cap-client",
                note_hmis_id=f"cap-{index}",
                location=baker.make("common.Location", address=baker.make("common.Address")),
            )

        # A row whose Location was deleted is not a pin and must not consume
        # the cap or inflate the count.
        baker.make(
            HmisNoteLocation,
            organization=self.org_1,
            client_hmis_id="cap-client",
            note_hmis_id="cap-unlocated",
            location=None,
        )

        with patch("hmis.schema.HMIS_NOTE_LOCATIONS_MAX", 2):
            response = self.execute_graphql(
                """
                query ($clientHmisId: String!) {
                    hmisNoteLocationsCount(clientHmisId: $clientHmisId)
                    hmisNoteLocations(clientHmisId: $clientHmisId) {
                        noteHmisId
                    }
                }
                """,
                {"clientHmisId": "cap-client"},
            )

        self.assertNotIn("errors", response)
        self.assertEqual(
            [location["noteHmisId"] for location in response["data"]["hmisNoteLocations"]],
            ["cap-2", "cap-1"],
        )
        self.assertEqual(response["data"]["hmisNoteLocationsCount"], 3)

    def test_linkages_of_a_note_we_hold_nothing_about_is_empty(self) -> None:
        response = self._linkages(note_hmis_id="never-seen")

        self.assertNotIn("errors", response)

        linkages = response["data"]["hmisNoteLinkages"]
        self.assertIsNone(linkages["location"])
        self.assertEqual(linkages["providedServices"], [])
        self.assertEqual(linkages["requestedServices"], [])
        self.assertEqual(linkages["tasks"], [])

    def test_bulk_linkages_scope_services_and_tasks_to_the_client(self) -> None:
        """A note id from another client must not return that client's rows."""
        other_note = "419"
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id="another-client",
            service_request=baker.make(ServiceRequest),
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_1,
        )
        baker.make(
            Task,
            hmis_note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id="another-client",
            organization=self.org_1,
            created_by=self.org_1_case_manager_1,
        )
        # Positive control: the same client's rows must still come back.
        baker.make(
            HmisNoteLocation,
            note_hmis_id=other_note,
            client_hmis_id=CLIENT_HMIS_ID,
            location=baker.make("common.Location", address=baker.make("common.Address")),
            organization=self.org_1,
        )
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=other_note,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=baker.make(ServiceRequest),
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_1,
        )
        baker.make(
            Task,
            hmis_note_hmis_id=other_note,
            client_hmis_id=CLIENT_HMIS_ID,
            organization=self.org_1,
            created_by=self.org_1_case_manager_1,
        )

        response = self.execute_graphql(
            """
            query ($clientHmisId: String!, $noteHmisIds: [String!]!) {
                hmisNoteLinkagesBulk(
                    clientHmisId: $clientHmisId
                    noteHmisIds: $noteHmisIds
                ) {
                    noteHmisId
                    providedServices { id }
                    requestedServices { id }
                    tasks { id }
                }
            }
            """,
            {
                "clientHmisId": CLIENT_HMIS_ID,
                "noteHmisIds": [NOTE_HMIS_ID, other_note],
            },
        )

        self.assertNotIn("errors", response)
        foreign, ours = response["data"]["hmisNoteLinkagesBulk"]
        self.assertEqual(foreign["providedServices"], [])
        self.assertEqual(foreign["requestedServices"], [])
        self.assertEqual(foreign["tasks"], [])
        self.assertEqual(len(ours["providedServices"]), 1)
        self.assertEqual(len(ours["tasks"]), 1)

    # -- tenancy    # -- tenancy -----------------------------------------------------------
    def test_another_organizations_linkages_are_invisible_and_immutable(self) -> None:
        """Clarity note ids are Clarity-wide, so the tenant is the only boundary."""
        baker.make(
            HmisNoteLocation,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            location=baker.make("common.Location", address=baker.make("common.Address")),
            organization=self.org_2,
        )
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=baker.make(ServiceRequest),
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_2,
        )

        linkages = self._linkages()["data"]["hmisNoteLinkages"]
        self.assertIsNone(linkages["location"])
        self.assertEqual(linkages["providedServices"], [])

        listed = self.execute_graphql(
            """
            query ($clientHmisId: String!) {
                hmisNoteLocations(clientHmisId: $clientHmisId) { noteHmisId }
            }
            """,
            {"clientHmisId": CLIENT_HMIS_ID},
        )
        self.assertEqual(listed["data"]["hmisNoteLocations"], [])

        deleted = self.execute_graphql(
            """
            mutation ($data: HmisNoteLinkInput!) {
                deleteHmisNoteLocation(data: $data) {
                    __typename
                    ... on OperationInfo { messages { message } }
                }
            }
            """,
            {"data": {"clientHmisId": CLIENT_HMIS_ID, "noteHmisId": NOTE_HMIS_ID}},
        )
        self.assertEqual(deleted["data"]["deleteHmisNoteLocation"]["__typename"], "OperationInfo")
        self.assertTrue(HmisNoteLocation.objects.filter(note_hmis_id=NOTE_HMIS_ID, organization=self.org_2).exists())

    def test_a_note_linked_by_another_organization_cannot_be_taken_over(self) -> None:
        baker.make(
            HmisNoteLocation,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            organization=self.org_2,
        )

        response = self._upsert_location([-118.25, 34.05])

        payload = response["data"]["upsertHmisNoteLocation"]
        self.assertEqual(payload["__typename"], "OperationInfo")
        self.assertIn("another organization", payload["messages"][0]["message"])
        link = HmisNoteLocation.objects.get(note_hmis_id=NOTE_HMIS_ID)
        self.assertEqual(link.organization_id, self.org_2.id)
        self.assertIsNone(link.location)

    def test_a_location_cannot_be_written_for_another_organizations_client(self) -> None:
        """Knowing the client id must not be enough to plant a row on it.

        The note id column is unique, so a planted row would also keep the real
        agency from ever linking that note.
        """
        baker.make(
            HmisNoteLocation,
            note_hmis_id="9001",
            client_hmis_id="2",
            organization=self.org_2,
        )

        response = self.execute_graphql(
            """
            mutation ($data: HmisNoteLocationInput!) {
                upsertHmisNoteLocation(data: $data) {
                    __typename
                    ... on OperationInfo { messages { message } }
                }
            }
            """,
            {
                "data": {
                    "clientHmisId": "2",
                    "noteHmisId": "9002",
                    "location": {
                        "point": [-118.25, 34.05],
                        "address": {
                            "formattedAddress": "123 Main St",
                            "addressComponents": "[]",
                        },
                    },
                }
            },
        )

        payload = response["data"]["upsertHmisNoteLocation"]
        self.assertEqual(payload["__typename"], "OperationInfo")
        self.assertIn("another organization", payload["messages"][0]["message"])
        self.assertFalse(HmisNoteLocation.objects.filter(note_hmis_id="9002").exists())

    def test_a_service_cannot_be_recorded_on_another_organizations_note(self) -> None:
        """A note with no location row carries its tenancy in its service links."""
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=baker.make(ServiceRequest),
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_2,
        )

        response = self.execute_graphql(
            """
            mutation ($data: CreateHmisNoteServiceRequestInput!) {
                createHmisNoteServiceRequest(data: $data) {
                    __typename
                    ... on OperationInfo { messages { message } }
                }
            }
            """,
            {
                "data": {
                    "clientHmisId": CLIENT_HMIS_ID,
                    "noteHmisId": NOTE_HMIS_ID,
                    "serviceOther": "Water bottles",
                    "serviceRequestType": "PROVIDED",
                }
            },
        )

        payload = response["data"]["createHmisNoteServiceRequest"]
        self.assertEqual(payload["__typename"], "OperationInfo")
        self.assertIn("another organization", payload["messages"][0]["message"])
        self.assertFalse(
            HmisNoteServiceRequest.objects.filter(note_hmis_id=NOTE_HMIS_ID, organization=self.org_1).exists()
        )

    def test_a_service_cannot_name_a_different_client_than_the_note(self) -> None:
        """The note's own client row wins over the id the caller submits."""
        self._upsert_location([-118.25, 34.05])

        response = self.execute_graphql(
            """
            mutation ($data: CreateHmisNoteServiceRequestInput!) {
                createHmisNoteServiceRequest(data: $data) {
                    __typename
                    ... on OperationInfo { messages { message } }
                }
            }
            """,
            {
                "data": {
                    "clientHmisId": "another-client",
                    "noteHmisId": NOTE_HMIS_ID,
                    "serviceOther": "Water bottles",
                    "serviceRequestType": "PROVIDED",
                }
            },
        )

        payload = response["data"]["createHmisNoteServiceRequest"]
        self.assertEqual(payload["__typename"], "OperationInfo")
        self.assertIn("different client", payload["messages"][0]["message"])
        self.assertFalse(HmisNoteServiceRequest.objects.filter(note_hmis_id=NOTE_HMIS_ID).exists())

    def test_unlinking_leaves_another_organizations_linkages_alone(self) -> None:
        baker.make(
            HmisNoteLocation,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            organization=self.org_2,
        )
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            service_request=baker.make(ServiceRequest),
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.org_2,
        )
        task = baker.make(Task, hmis_note_hmis_id=NOTE_HMIS_ID, organization=self.org_2)

        response = self._unlink()

        self.assertNotIn("errors", response)
        self.assertTrue(HmisNoteLocation.objects.filter(note_hmis_id=NOTE_HMIS_ID).exists())
        self.assertTrue(HmisNoteServiceRequest.objects.filter(note_hmis_id=NOTE_HMIS_ID).exists())
        self.assertTrue(Task.objects.filter(pk=task.pk).exists())

    # -- query cost --------------------------------------------------------
    def test_the_location_list_does_not_query_per_row(self) -> None:
        """The map renders one pin per row, including its address.

        `select_related("location", "location__address")` is what keeps this
        constant; without it each pin costs its own address query.
        """
        for note_id in ("418", "419", "420"):
            baker.make(
                HmisNoteLocation,
                note_hmis_id=note_id,
                client_hmis_id=CLIENT_HMIS_ID,
                location=baker.make(
                    "common.Location",
                    address=baker.make("common.Address"),
                ),
                organization=self.org_1,
            )

        query = """
            query ($clientHmisId: String!) {
                hmisNoteLocations(clientHmisId: $clientHmisId) {
                    noteHmisId
                    location { id address { street } }
                }
            }
        """
        variables = {"clientHmisId": CLIENT_HMIS_ID}

        # Warm the permission caches: the assertions below are about the list.
        self.execute_graphql(query, variables)

        # Three: the list itself, the session row `IsHmisAuthenticated` reads on
        # every HMIS request, and the caller's organizations. The pin count must
        # not appear here.
        with self.assertNumQueries(3):
            response = self.execute_graphql(query, variables)

        self.assertEqual(len(response["data"]["hmisNoteLocations"]), 3)

    def test_the_linkage_query_does_not_query_per_service_or_task(self) -> None:
        """One location, two services and two tasks must not cost five queries."""
        baker.make(
            HmisNoteLocation,
            note_hmis_id=NOTE_HMIS_ID,
            client_hmis_id=CLIENT_HMIS_ID,
            location=baker.make("common.Location", address=baker.make("common.Address")),
            organization=self.org_1,
        )
        for _ in range(2):
            baker.make(
                HmisNoteServiceRequest,
                note_hmis_id=NOTE_HMIS_ID,
                client_hmis_id=CLIENT_HMIS_ID,
                service_request=baker.make(ServiceRequest),
                service_request_type=ServiceRequestTypeEnum.PROVIDED,
                organization=self.org_1,
            )
            baker.make(
                Task,
                hmis_note_hmis_id=NOTE_HMIS_ID,
                client_hmis_id=CLIENT_HMIS_ID,
                organization=self.org_1,
                created_by=self.org_1_case_manager_1,
            )

        query = """
            query ($clientHmisId: String!, $noteHmisId: String!) {
                hmisNoteLinkages(clientHmisId: $clientHmisId, noteHmisId: $noteHmisId) {
                    location { id address { street } }
                    providedServices { id service { id label } }
                    requestedServices { id }
                    tasks { id summary organization { id } createdBy { id } }
                }
            }
        """
        variables = {"clientHmisId": CLIENT_HMIS_ID, "noteHmisId": NOTE_HMIS_ID}

        self.execute_graphql(query, variables)

        # Five: the caller, the caller's organizations, the location with its
        # address joined in one read, the service links with their services, and
        # the tasks with their organization and author eagerly loaded. A per-row
        # query for a service, an address or a task would show up here.
        with self.assertNumQueries(5):
            self.execute_graphql(query, variables)
