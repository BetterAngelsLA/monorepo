from unittest.mock import ANY, patch

import time_machine
from django.test import ignore_warnings
from django.utils import timezone
from unittest_parametrize import parametrize

from common.models import Location
from notes.models import Note, OrganizationService, ServiceRequest
from notes.tests.utils import NoteGraphQLBaseTestCase
from tasks.tests.utils import TaskGraphQLUtilsMixin


@ignore_warnings(category=UserWarning)
class NoteMutationTestCase(NoteGraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()
        self._handle_user_login("org_1_case_manager_1")

    @time_machine.travel("03-12-2024 10:11:12+00:00", tick=False)
    def test_create_note_mutation(self) -> None:
        expected_query_count = 15
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self._create_note_fixture(
                {
                    "purpose": "New note purpose",
                    "publicDetails": "New public details",
                    "clientProfile": self.client_profile_1.pk,
                }
            )

        created_note = response["data"]["createNote"]
        expected_note = {
            "id": ANY,
            "clientProfile": {"id": str(self.client_profile_1.pk)},
            "createdBy": {"id": str(self.org_1_case_manager_1.pk)},
            "interactedAt": "2024-03-12T10:11:12+00:00",
            "isSubmitted": False,
            "location": None,
            "privateDetails": "",
            "providedServices": [],
            "publicDetails": "New public details",
            "purpose": "New note purpose",
            "requestedServices": [],
            "team": None,
            "tasks": [],
        }
        self.assertEqual(created_note, expected_note)

    @time_machine.travel("03-12-2024 10:11:12+00:00", tick=False)
    def test_update_note_mutation(self) -> None:
        json_address_input, _ = self._get_address_inputs()
        location_input = {
            "address": json_address_input,
            "point": self.point,
            "pointOfInterest": self.point_of_interest,
        }
        variables = {
            "id": self.note["id"],
            "purpose": "Updated note purpose",
            "teamId": str(self.org_1_team_1.pk),
            "location": location_input,
            "publicDetails": "Updated public details",
            "privateDetails": "Updated private details",
            "isSubmitted": False,
            "interactedAt": "2024-03-12T10:11:12+00:00",
        }

        expected_query_count = 29
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self._update_note_fixture(variables)

        updated_note = response["data"]["updateNote"]
        expected_note = {
            "id": self.note["id"],
            "purpose": "Updated note purpose",
            "team": {"id": str(self.org_1_team_1.pk), "name": self.org_1_team_1.name},
            "tasks": [],
            "location": {
                "id": ANY,
                "address": {
                    "street": self.address.street,
                    "city": self.address.city,
                    "state": self.address.state,
                    "zipCode": self.address.zip_code,
                },
                "point": self.point,
                "pointOfInterest": self.point_of_interest,
            },
            "providedServices": [],
            "requestedServices": [],
            "publicDetails": "Updated public details",
            "privateDetails": "Updated private details",
            "isSubmitted": False,
            "clientProfile": {"id": str(self.client_profile_1.pk)},
            "createdBy": {"id": str(self.org_1_case_manager_1.pk)},
            "interactedAt": "2024-03-12T10:11:12+00:00",
        }
        self.assertEqual(updated_note, expected_note)

    @time_machine.travel("03-12-2024 10:11:12+00:00", tick=False)
    def test_partial_update_note_mutation(self) -> None:
        variables = {
            "id": self.note["id"],
            "isSubmitted": True,
            "interactedAt": "2024-03-12T10:11:12+00:00",
        }

        expected_query_count = 17
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self._update_note_fixture(variables)

        updated_note = response["data"]["updateNote"]
        expected_note = {
            "id": self.note["id"],
            "clientProfile": {"id": str(self.client_profile_1.pk)},
            "createdBy": {"id": str(self.org_1_case_manager_1.pk)},
            "interactedAt": "2024-03-12T10:11:12+00:00",
            "isSubmitted": True,
            "location": None,
            "privateDetails": "",
            "providedServices": [],
            "publicDetails": f"{self.client_profile_1.full_name}'s public details",
            "purpose": f"Session with {self.client_profile_1.full_name}",
            "requestedServices": [],
            "team": None,
            "tasks": [],
        }
        self.assertEqual(updated_note, expected_note)

    def test_update_note_omitted_team_id_preserves_team(self) -> None:
        """Regression: an update that never mentions teamId used to clear it."""
        self._update_note_fixture({"id": self.note["id"], "teamId": str(self.org_1_team_1.pk)})

        response = self._update_note_fixture({"id": self.note["id"], "purpose": "Changed purpose only"})

        self.assertIsNotNone(response["data"]["updateNote"])
        self.assertEqual(Note.objects.get(pk=self.note["id"]).team_id, self.org_1_team_1.pk)

    def test_update_note_explicit_null_team_id_clears_team(self) -> None:
        """The team picker offers "none", so the mutation has to accept an explicit null.

        A bare ``Maybe[ID]`` rejects one during argument conversion, which failed
        the whole mutation rather than clearing the team.
        """
        self._update_note_fixture({"id": self.note["id"], "teamId": str(self.org_1_team_1.pk)})

        response = self._update_note_fixture({"id": self.note["id"], "teamId": None})

        self.assertIsNone(response.get("errors"))
        self.assertIsNone(response["data"]["updateNote"]["team"])
        self.assertIsNone(Note.objects.get(pk=self.note["id"]).team_id)

    def test_nested_task_team_id_is_assigned(self) -> None:
        """A team on a nested task reaches the FK.

        Nested tasks go through ``asdict``, so ``task_create`` receives the raw
        GraphQL string rather than the narrowed int the top-level paths pass. This
        pins that the assignment still lands.
        """
        response = self._update_note_fixture(
            {
                "id": self.note["id"],
                "tasks": [{"summary": "Follow up call", "teamId": str(self.org_1_team_1.pk)}],
            }
        )

        self.assertIsNone(response.get("errors"))
        task = Note.objects.get(pk=self.note["id"]).tasks.get()
        self.assertEqual(task.team_id, self.org_1_team_1.pk)

    def test_update_note_with_nested_relations_mutation(self) -> None:
        """Test that updateNote can create nested services and tasks via replace-all semantics."""
        bag_svc = OrganizationService.objects.get(label="Bag(s)")

        variables = {
            "id": self.note["id"],
            "providedServices": [{"serviceId": str(bag_svc.pk)}],
            "requestedServices": [{"serviceOther": "custom requested svc"}],
            "tasks": [{"summary": "Follow up call"}],
        }

        response = self._update_note_fixture(variables)
        updated_note = response["data"]["updateNote"]

        self.assertEqual(len(updated_note["providedServices"]), 1)
        self.assertEqual(updated_note["providedServices"][0]["service"]["label"], "Bag(s)")
        self.assertEqual(len(updated_note["requestedServices"]), 1)
        self.assertEqual(updated_note["requestedServices"][0]["service"]["label"], "custom requested svc")
        self.assertEqual(len(updated_note["tasks"]), 1)
        self.assertEqual(updated_note["tasks"][0]["summary"], "Follow up call")

        # Verify DB state
        note = Note.objects.get(id=self.note["id"])
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)
        self.assertEqual(note.tasks.count(), 1)

    def test_nested_task_without_assignee_stores_null(self) -> None:
        """An omitted nested assignee must not reach the FK as ``UNSET``.

        ``asdict`` drops ``UNSET`` members at every level, so ``task_create``
        sees no ``assignee_id`` key at all. This pins that the column lands as
        NULL rather than as a sentinel object.
        """
        response = self._update_note_fixture(
            {
                "id": self.note["id"],
                "tasks": [{"summary": "Follow up call"}],
            }
        )

        self.assertIsNone(response.get("errors"))
        task = Note.objects.get(pk=self.note["id"]).tasks.get()
        self.assertIsNone(task.assignee_id)

    def test_update_note_replaces_nested_relations(self) -> None:
        """Test that sending nested relations replaces existing ones (delete old + create new)."""
        bag_svc = OrganizationService.objects.get(label="Bag(s)")
        blanket_svc = OrganizationService.objects.get(label="Blanket")

        # First update: add a provided service and a task
        self._update_note_fixture(
            {
                "id": self.note["id"],
                "providedServices": [{"serviceId": str(bag_svc.pk)}],
                "tasks": [{"summary": "Old task"}],
            }
        )
        note = Note.objects.get(id=self.note["id"])
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.tasks.count(), 1)
        old_service = note.provided_services.first()
        assert old_service is not None
        old_service_id = old_service.pk

        # Second update: replace with different service and task
        response = self._update_note_fixture(
            {
                "id": self.note["id"],
                "providedServices": [{"serviceId": str(blanket_svc.pk)}],
                "tasks": [{"summary": "New task A"}, {"summary": "New task B"}],
            }
        )
        updated_note = response["data"]["updateNote"]

        # New items replaced old ones
        self.assertEqual(len(updated_note["providedServices"]), 1)
        self.assertEqual(updated_note["providedServices"][0]["service"]["label"], "Blanket")
        self.assertEqual(len(updated_note["tasks"]), 2)

        note.refresh_from_db()
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.tasks.count(), 2)

        # Old items were deleted
        self.assertFalse(ServiceRequest.objects.filter(pk=old_service_id).exists())
        new_service = note.provided_services.first()
        assert new_service is not None
        self.assertNotEqual(new_service.pk, old_service_id)

    def test_update_note_empty_list_clears_relations(self) -> None:
        """Test that sending an empty list removes all existing nested relations."""
        bag_svc = OrganizationService.objects.get(label="Bag(s)")

        # First: add services and tasks
        self._update_note_fixture(
            {
                "id": self.note["id"],
                "providedServices": [{"serviceId": str(bag_svc.pk)}],
                "requestedServices": [{"serviceOther": "something"}],
                "tasks": [{"summary": "Some task"}],
            }
        )
        note = Note.objects.get(id=self.note["id"])
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)
        self.assertEqual(note.tasks.count(), 1)

        # Second: send empty lists to clear them
        response = self._update_note_fixture(
            {
                "id": self.note["id"],
                "providedServices": [],
                "requestedServices": [],
                "tasks": [],
            }
        )
        updated_note = response["data"]["updateNote"]

        self.assertEqual(updated_note["providedServices"], [])
        self.assertEqual(updated_note["requestedServices"], [])
        self.assertEqual(updated_note["tasks"], [])

        note.refresh_from_db()
        self.assertEqual(note.provided_services.count(), 0)
        self.assertEqual(note.requested_services.count(), 0)
        self.assertEqual(note.tasks.count(), 0)

    def test_update_note_omitted_relations_unchanged(self) -> None:
        """Test that omitting nested relations (UNSET) leaves existing ones untouched."""
        bag_svc = OrganizationService.objects.get(label="Bag(s)")

        # First: add a provided service
        self._update_note_fixture(
            {
                "id": self.note["id"],
                "providedServices": [{"serviceId": str(bag_svc.pk)}],
                "tasks": [{"summary": "Existing task"}],
            }
        )
        note = Note.objects.get(id=self.note["id"])
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.tasks.count(), 1)

        # Second: update only a scalar field — relations should be untouched
        response = self._update_note_fixture(
            {
                "id": self.note["id"],
                "purpose": "Changed purpose only",
            }
        )
        updated_note = response["data"]["updateNote"]

        self.assertEqual(updated_note["purpose"], "Changed purpose only")
        self.assertEqual(len(updated_note["providedServices"]), 1)
        self.assertEqual(len(updated_note["tasks"]), 1)

        note.refresh_from_db()
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.tasks.count(), 1)

    def test_update_note_location_mutation(self) -> None:
        note_id = self.note["id"]
        json_address_input, address_input = self._get_address_inputs()

        location = {
            "address": json_address_input,
            "point": self.point,
            "pointOfInterest": self.point_of_interest,
        }
        variables = {
            "id": note_id,
            "location": location,
        }

        expected_query_count = 16
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self._update_note_location_fixture(variables)

        assert isinstance(address_input["addressComponents"], list)
        expected_address = {
            "street": (
                f"{address_input['addressComponents'][0]['long_name']} "
                f"{address_input['addressComponents'][1]['long_name']}"
            ),
            "city": address_input["addressComponents"][3]["long_name"],
            "state": address_input["addressComponents"][5]["short_name"],
            "zipCode": address_input["addressComponents"][7]["long_name"],
        }

        updated_note_location = response["data"]["updateNoteLocation"]["location"]
        self.assertEqual(updated_note_location["point"], self.point)
        self.assertEqual(updated_note_location["address"], expected_address)

        note = Note.objects.get(id=note_id)
        self.assertIsNotNone(note.location)

        location = Location.objects.get(id=note.location.pk)  # type: ignore
        self.assertEqual(note, location.notes.first())

    def test_create_note_service_request_mutation(self) -> None:
        bag_svc = OrganizationService.objects.get(label="Bag(s)")

        variables = {
            "serviceId": str(bag_svc.pk),
            "noteId": self.note["id"],
            "serviceRequestType": "PROVIDED",
        }

        initial_org_service_count = OrganizationService.objects.count()

        response = self._create_note_service_request_fixture(variables)
        self.assertEqual(initial_org_service_count, OrganizationService.objects.count())

        response_service_request = response["data"]["createNoteServiceRequest"]
        service_request = ServiceRequest.objects.get(id=response_service_request["id"])
        note = Note.objects.get(id=self.note["id"])

        assert service_request.service
        self.assertIn(service_request, note.provided_services.all())

        self.assertEqual(response_service_request["service"]["id"], str(bag_svc.pk))
        self.assertEqual(response_service_request["service"]["label"], bag_svc.label)

        self.assertEqual(service_request.service.pk, bag_svc.pk)
        self.assertEqual(service_request.service.label, bag_svc.label)
        self.assertEqual(service_request.service.category, bag_svc.category)

    def test_create_note_service_request_mutation_other(self) -> None:
        variables = {
            "serviceOther": "custom org svc",
            "noteId": self.note["id"],
            "serviceRequestType": "PROVIDED",
        }

        initial_org_service_count = OrganizationService.objects.count()

        response = self._create_note_service_request_fixture(variables)
        self.assertEqual(initial_org_service_count + 1, OrganizationService.objects.count())

        response_service_request = response["data"]["createNoteServiceRequest"]
        service_request = ServiceRequest.objects.get(id=response_service_request["id"])
        note = Note.objects.get(id=self.note["id"])
        org_service_id = OrganizationService.objects.get(label="custom org svc", organization=self.org_1).pk

        assert service_request.service
        self.assertIn(service_request, note.provided_services.all())

        self.assertEqual(response_service_request["service"]["id"], str(org_service_id))
        self.assertEqual(response_service_request["service"]["label"], "custom org svc")

        self.assertEqual(service_request.service.pk, org_service_id)
        self.assertEqual(service_request.service.label, "custom org svc")
        self.assertIsNone(service_request.service.category)

    @parametrize(
        "provided_type, expected_type",
        [("REQUESTED", "requested_services"), ("PROVIDED", "provided_services")],
    )
    def test_create_note_service_request_mutation_type_status(
        self,
        provided_type: str,
        expected_type: str,
    ) -> None:
        service = OrganizationService.objects.get(label="Bag(s)")
        variables = {
            "serviceId": str(service.pk),
            "noteId": self.note["id"],
            "serviceRequestType": provided_type,
        }

        note = Note.objects.get(id=self.note["id"])
        self.assertEqual(getattr(note, expected_type).count(), 0)

        response = self._create_note_service_request_fixture(variables)

        service_request = ServiceRequest.objects.get(id=response["data"]["createNoteServiceRequest"]["id"])
        note = Note.objects.get(id=self.note["id"])
        self.assertIn(service_request, getattr(note, expected_type).all())

    def test_delete_note_mutation(self) -> None:
        # Two fewer than before: the dropped guardian tables no longer take a
        # cascade check on delete.
        expected_query_count = 14
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self._delete_note_fixture(self.note["id"])

        self.assertEqual(
            response["data"]["deleteNote"],
            {"__typename": "NoteType", "id": self.note["id"]},
        )

        with self.assertRaises(Note.DoesNotExist):
            Note.objects.get(id=self.note["id"])


class NoteRevertMutationTestCase(NoteGraphQLBaseTestCase, TaskGraphQLUtilsMixin):
    """
    Asserts that when revertNote mutation is called, the Note instance and all of
    it's related model instances are reverted to their states at the specified moment.
    """

    def setUp(self) -> None:
        super().setUp()
        self._handle_user_login("org_1_case_manager_1")
        self.task_note_fields = """
            purposes {
                id
                title
            }
            nextSteps {
                id
                title
            }
        """
        self.service_note_fields = """
            providedServices {
                id
            }
            requestedServices {
                id
            }
        """

    def test_revert_note_mutation_restores_note_details_to_creation(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Save now as revert_before_timestamp
        2. Update note purpose and public details
        3. Revert to revert_before_timestamp from Step 1
        4. Assert note has details from Step 0
        5. Save now as revert_before_timestamp
        6. Revert to revert_before_timestamp from Step 5
        7. Assert note has details from Step 0
        """
        note_id = self.note["id"]

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        other_json_address_input, _ = self._get_address_inputs(street_number_override="999")
        other_location_input = {
            "address": other_json_address_input,
            "point": [-118.0, 34.0],
            "pointOfInterest": "Discarded POI",
        }
        # Update - should be discarded
        self._update_note_fixture(
            {
                "id": note_id,
                "purpose": "Discarded Purpose",
                "publicDetails": "Discarded Body",
                "location": other_location_input,
            }
        )

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}
        note_fields = """
            purpose
            publicDetails
            location {
                id
            }
        """

        expected_query_count = 17
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, note_fields)["data"]["revertNote"]

        self.assertEqual(reverted_note["purpose"], "Session with Dale Cooper")
        self.assertEqual(reverted_note["publicDetails"], "Dale Cooper's public details")
        self.assertIsNone(reverted_note["location"])

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}
        expected_query_count = 12
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, note_fields)["data"]["revertNote"]

        self.assertEqual(reverted_note["purpose"], "Session with Dale Cooper")
        self.assertEqual(reverted_note["publicDetails"], "Dale Cooper's public details")
        self.assertIsNone(reverted_note["location"])

    def test_revert_note_mutation_restores_note_details(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Update note purpose and public details
        2. Save now as revert_before_timestamp
        3. Update note purpose and public details
        4. Revert to revert_before_timestamp from Step 2
        5. Assert note has details from Step 1
        6. Save now as revert_before_timestamp
        7. Revert to revert_before_timestamp from Step 6
        8. Assert note has details from Step 1
        """
        note_id = self.note["id"]

        json_address_input, _ = self._get_address_inputs()
        location_input = {
            "address": json_address_input,
            "point": self.point,
            "pointOfInterest": self.point_of_interest,
        }
        # Update - should be persisted
        self._update_note_fixture(
            {
                "id": note_id,
                "purpose": "Updated purpose",
                "publicDetails": "Updated Body",
                "location": location_input,
            }
        )

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        other_json_address_input, _ = self._get_address_inputs(street_number_override="999")
        other_location_input = {
            "address": other_json_address_input,
            "point": [-118.0, 34.0],
            "pointOfInterest": "Discarded POI",
        }
        # Update - should be discarded
        self._update_note_fixture(
            {
                "id": note_id,
                "purpose": "Discarded purpose",
                "publicDetails": "Discarded Body",
                "location": other_location_input,
            }
        )

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}
        note_fields = """
            purpose
            publicDetails
        """
        expected_query_count = 17
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, note_fields)["data"]["revertNote"]

        self.assertEqual(reverted_note["purpose"], "Updated purpose")
        self.assertEqual(reverted_note["publicDetails"], "Updated Body")

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}
        expected_query_count = 12
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, note_fields)["data"]["revertNote"]

        self.assertEqual(reverted_note["purpose"], "Updated purpose")
        self.assertEqual(reverted_note["publicDetails"], "Updated Body")

    def test_revert_note_mutation_reverts_updated_location(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Add a location
        2. Save now as revert_before_timestamp
        3. Update the location
        4. Revert to revert_before_timestamp from Step 2
        5. Assert note has location from Step 1
        """
        note_id = self.note["id"]
        json_address_input, _ = self._get_address_inputs()

        location = {
            "address": json_address_input,
            "point": self.point,
            "pointOfInterest": self.point_of_interest,
        }
        variables = {
            "id": note_id,
            "location": location,
        }

        # Update - should be persisted
        self._update_note_location_fixture(variables)

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        discarded_json_address_input, discarded_address_input = self._get_address_inputs(street_number_override="104")
        discarded_point = [-118.0, 34.0]
        discarded_point_of_interest = "Another interesting point"

        location = {
            "address": discarded_json_address_input,
            "point": discarded_point,
            "pointOfInterest": discarded_point_of_interest,
        }
        variables = {
            "id": note_id,
            "location": location,
        }
        note_fields = """
            location {
                address {
                    street
                }
                point
                pointOfInterest
            }
        """

        # Update - should be discarded
        note_location_to_discard = self._update_note_location_fixture(variables)["data"]["updateNoteLocation"]
        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}

        # Confirm the note location was updated
        self.assertEqual("104 West 1st Street", note_location_to_discard["location"]["address"]["street"])
        self.assertEqual(discarded_point, note_location_to_discard["location"]["point"])
        self.assertEqual(discarded_point_of_interest, note_location_to_discard["location"]["pointOfInterest"])

        expected_query_count = 19
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, note_fields)["data"]["revertNote"]

        self.assertEqual(reverted_note["location"]["address"]["street"], self.street)
        self.assertEqual(reverted_note["location"]["point"], self.point)
        self.assertEqual(reverted_note["location"]["pointOfInterest"], self.point_of_interest)

    def test_revert_note_mutation_removes_added_service_requests(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Add 1 requested service and 1 provided service
        2. Save now as revert_before_timestamp
        3. Add another requested service and provided service
        4. Revert to revert_before_timestamp from Step 2
        5. Assert note has only the associations from Step 2
        """
        note_id = self.note["id"]
        note = Note.objects.get(id=note_id)
        blanket_svc = OrganizationService.objects.get(label="Blanket")
        water_svc = OrganizationService.objects.get(label="Water")
        clothes_svc = OrganizationService.objects.get(label="Clothes")
        food_svc = OrganizationService.objects.get(label="Food")

        # Add associations that will be persisted
        self._create_note_service_request_fixture(
            {
                "serviceId": str(blanket_svc.pk),
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )
        self._create_note_service_request_fixture(
            {
                "serviceId": str(water_svc.pk),
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        # Add associations that will be discarded
        discarded_requested_service_id = self._create_note_service_request_fixture(
            {
                "serviceId": str(clothes_svc.pk),
                "serviceOther": None,
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )["data"]["createNoteServiceRequest"]["id"]

        discarded_provided_service_id = self._create_note_service_request_fixture(
            {
                "serviceId": str(food_svc.pk),
                "serviceOther": None,
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )["data"]["createNoteServiceRequest"]["id"]

        self.assertEqual(note.provided_services.count(), 2)
        self.assertEqual(note.requested_services.count(), 2)

        # Revert to revert_before_timestamp state
        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}

        # Four fewer than before: the dropped guardian tables no longer take
        # cascade checks.  (The two-query HMIS note-column saving is already in
        # the previous pin.)
        expected_query_count = 34
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, self.service_note_fields)["data"]["revertNote"]

        self.assertEqual(len(reverted_note["providedServices"]), 1)
        self.assertEqual(len(reverted_note["requestedServices"]), 1)

        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)

        # Assert that discarded service requests were deleted
        self.assertEqual(
            ServiceRequest.objects.filter(
                id__in=[discarded_requested_service_id, discarded_provided_service_id]
            ).count(),
            0,
        )

    def test_revert_note_mutation_removes_added_custom_service_requests(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Add 1 custom requested service and 1 custom provided service
        2. Save now as revert_before_timestamp
        3. Add another custom requested service and custom provided service
        4. Revert to revert_before_timestamp from Step 2
        5. Assert note has only the associations from Step 2
        """
        note_id = self.note["id"]
        note = Note.objects.get(id=note_id)

        # Add associations that will be persisted
        self._create_note_service_request_fixture(
            {
                "serviceOther": "Other Service",
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )
        self._create_note_service_request_fixture(
            {
                "serviceOther": "Other Service",
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        # Add associations that will be discarded
        discarded_requested_service_id = self._create_note_service_request_fixture(
            {
                "serviceOther": "Discarded Other Service",
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )["data"]["createNoteServiceRequest"]["id"]

        discarded_provided_service_id = self._create_note_service_request_fixture(
            {
                "serviceOther": "Discarded Other Service",
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )["data"]["createNoteServiceRequest"]["id"]

        self.assertEqual(note.provided_services.count(), 2)
        self.assertEqual(note.requested_services.count(), 2)

        # Revert to revert_before_timestamp state
        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}

        # Four fewer than before: the dropped guardian tables no longer take
        # cascade checks while the reverted service requests are removed.
        expected_query_count = 36
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, self.service_note_fields)["data"]["revertNote"]

        self.assertEqual(len(reverted_note["providedServices"]), 1)
        self.assertEqual(len(reverted_note["requestedServices"]), 1)

        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)

        # Assert that discarded service requests were deleted
        self.assertEqual(
            ServiceRequest.objects.filter(
                id__in=[discarded_requested_service_id, discarded_provided_service_id]
            ).count(),
            0,
        )

    def test_revert_note_mutation_returns_removed_service_requests(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Add 2 requested service and 2 provided service
        2. Save now as revert_before_timestamp
        3. Remove 1 requested service and 1 provided service
        4. Revert to revert_before_timestamp from Step 2
        5. Assert note has only the associations from Step 1
        """
        note_id = self.note["id"]
        note = Note.objects.get(id=note_id)
        total_service_request_count = ServiceRequest.objects.count()

        blanket_svc = OrganizationService.objects.get(label="Blanket")
        water_svc = OrganizationService.objects.get(label="Water")
        clothes_svc = OrganizationService.objects.get(label="Clothes")
        food_svc = OrganizationService.objects.get(label="Food")

        # Add associations that will be persisted
        self._create_note_service_request_fixture(
            {
                "serviceId": str(blanket_svc.pk),
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )
        self._create_note_service_request_fixture(
            {
                "serviceId": str(water_svc.pk),
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )
        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)

        # Add associations that will be removed and then reverted
        reverted_requested_service = self._create_note_service_request_fixture(
            {
                "serviceId": str(clothes_svc.pk),
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )["data"]["createNoteServiceRequest"]

        reverted_provided_service = self._create_note_service_request_fixture(
            {
                "serviceId": str(food_svc.pk),
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )["data"]["createNoteServiceRequest"]

        self.assertEqual(note.provided_services.count(), 2)
        self.assertEqual(note.requested_services.count(), 2)

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        # Delete service requests - should be discarded
        self._delete_service_request_fixture(reverted_provided_service["id"])
        self._delete_service_request_fixture(reverted_requested_service["id"])

        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}

        expected_query_count = 50
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, self.service_note_fields)["data"]["revertNote"]

        self.assertEqual(len(reverted_note["providedServices"]), 2)
        self.assertEqual(len(reverted_note["requestedServices"]), 2)

        self.assertEqual(note.provided_services.count(), 2)
        self.assertEqual(note.requested_services.count(), 2)

        self.assertEqual(ServiceRequest.objects.count(), total_service_request_count + 4)

    def test_revert_note_mutation_returns_removed_custom_service_requests(self) -> None:
        """
        Test Actions:
        0. Setup creates a note
        1. Add 2 custom requested service and 2 custom provided service
        2. Save now as revert_before_timestamp
        3. Remove 1 custom requested service and 1 custom provided service
        4. Revert to revert_before_timestamp from Step 2
        5. Assert note has only the associations from Step 1
        """
        note_id = self.note["id"]
        note = Note.objects.get(id=note_id)
        total_service_request_count = ServiceRequest.objects.count()

        # Add associations that will be persisted
        self._create_note_service_request_fixture(
            {
                "serviceOther": "Other Service",
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )
        self._create_note_service_request_fixture(
            {
                "serviceOther": "Other Service",
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )

        # Add associations that will be removed and then reverted
        reverted_requested_service = self._create_note_service_request_fixture(
            {
                "serviceOther": "Retrieved Other Service",
                "noteId": note_id,
                "serviceRequestType": "REQUESTED",
            }
        )["data"]["createNoteServiceRequest"]

        reverted_provided_service = self._create_note_service_request_fixture(
            {
                "serviceOther": "Retrieved Other Service",
                "noteId": note_id,
                "serviceRequestType": "PROVIDED",
            }
        )["data"]["createNoteServiceRequest"]

        self.assertEqual(note.provided_services.count(), 2)
        self.assertEqual(note.requested_services.count(), 2)

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        # Delete service requests - should be discarded
        self._delete_service_request_fixture(reverted_provided_service["id"])
        self._delete_service_request_fixture(reverted_requested_service["id"])

        self.assertEqual(note.provided_services.count(), 1)
        self.assertEqual(note.requested_services.count(), 1)

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}

        expected_query_count = 50
        with self.assertNumQueriesWithoutCache(expected_query_count):
            reverted_note = self._revert_note_fixture(variables, self.service_note_fields)["data"]["revertNote"]

        self.assertEqual(len(reverted_note["providedServices"]), 2)
        self.assertEqual(len(reverted_note["requestedServices"]), 2)

        self.assertEqual(note.provided_services.count(), 2)
        self.assertEqual(note.requested_services.count(), 2)

        self.assertEqual(ServiceRequest.objects.count(), total_service_request_count + 4)

    def test_revert_note_mutation_fails_in_atomic_transaction(self) -> None:
        """
        Asserts that when revertNote mutation fails, the Note instance is not partially updated
        and the error is surfaced to the client.
        """
        note_id = self.note["id"]
        self._update_note_fixture({"id": note_id, "purpose": "Updated Purpose"})

        # Select a moment to revert to
        revert_before_timestamp = timezone.now()

        # Update - should be persisted because revert fails
        self._update_note_fixture({"id": note_id, "purpose": "Discarded Purpose"})

        variables = {"id": note_id, "revertBeforeTimestamp": revert_before_timestamp}
        note_fields = """
            purpose
        """

        with patch(
            "notes.utils.note_reverter_util.NoteReverter._revert_changes_to_all_related_models",
            side_effect=Exception("oops"),
        ):
            response = self._revert_note_fixture(variables, note_fields)

        # The error should propagate, not be silently swallowed
        self.assertIsNotNone(response.get("errors"), "Expected an error response when revert fails")

        # Verify atomicity: the note should remain in its pre-revert state
        note = Note.objects.get(pk=note_id)
        self.assertEqual(note.purpose, "Discarded Purpose")


class NoteUnmatchableIdTestCase(NoteGraphQLBaseTestCase):
    """An id the column cannot hold names no row, so it is a miss, not a crash."""

    def setUp(self) -> None:
        super().setUp()
        self._handle_user_login("org_1_case_manager_1")

    def test_create_note_rejects_an_unmatchable_team_id(self) -> None:
        response = self._create_note_fixture(
            {
                "purpose": "Org 1 note",
                "publicDetails": "Should not be created",
                "clientProfile": self.client_profile_1.pk,
                "teamId": "abc",
            }
        )

        messages = response["data"]["createNote"]["messages"]
        self.assertEqual(len(messages), 1, messages)
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["field"], "team")
        self.assertIn("abc", messages[0]["message"])
        self.assertEqual(Note.objects.filter(purpose="Org 1 note").count(), 0)

    def test_create_note_rejects_an_unmatchable_team_id_on_a_nested_task(self) -> None:
        response = self._create_note_fixture(
            {
                "purpose": "Org 1 note",
                "publicDetails": "Should not be created",
                "clientProfile": self.client_profile_1.pk,
                "tasks": [{"summary": "Follow up", "teamId": "abc"}],
            }
        )

        messages = response["data"]["createNote"]["messages"]
        self.assertEqual(len(messages), 1, messages)
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["field"], "team")
        self.assertIn("abc", messages[0]["message"])
        self.assertEqual(Note.objects.filter(purpose="Org 1 note").count(), 0)

    def test_update_note_denies_an_unmatchable_id(self) -> None:
        unmatchable = self._update_note_fixture({"id": "abc", "purpose": "Amended"})
        missing = self._update_note_fixture({"id": "99999999", "purpose": "Amended"})

        self.assertEqual(
            unmatchable["data"]["updateNote"]["messages"],
            missing["data"]["updateNote"]["messages"],
        )
        self.assertEqual(unmatchable["data"]["updateNote"]["messages"][0]["kind"], "PERMISSION")


class NoteTeamValidationMutationTestCase(NoteGraphQLBaseTestCase):
    """A note may only reference a team from its own organization."""

    def setUp(self) -> None:
        super().setUp()
        self._handle_user_login("org_1_case_manager_1")

    def test_create_note_rejects_a_team_from_another_org(self) -> None:
        response = self._create_note_fixture(
            {
                "purpose": "Org 1 note",
                "publicDetails": "Should not be created",
                "clientProfile": self.client_profile_1.pk,
                "teamId": str(self.org_2_team_1.pk),
            }
        )

        messages = response["data"]["createNote"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected team does not belong to this organization.")
        self.assertEqual(messages[0]["field"], "team")
        self.assertEqual(Note.objects.filter(purpose="Org 1 note").count(), 0)

    def test_create_note_rejects_a_nested_task_team_from_another_org(self) -> None:
        response = self._create_note_fixture(
            {
                "purpose": "Org 1 note",
                "publicDetails": "Should not be created",
                "clientProfile": self.client_profile_1.pk,
                "tasks": [{"summary": "Follow up", "teamId": str(self.org_2_team_1.pk)}],
            }
        )

        messages = response["data"]["createNote"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected team does not belong to this organization.")
        self.assertEqual(messages[0]["field"], "team")
        self.assertEqual(Note.objects.filter(purpose="Org 1 note").count(), 0)

    def test_update_note_rejects_a_team_from_another_org(self) -> None:
        response = self._update_note_fixture({"id": self.note["id"], "teamId": str(self.org_2_team_1.pk)})

        messages = response["data"]["updateNote"]["messages"]
        self.assertEqual(messages[0]["kind"], "VALIDATION")
        self.assertEqual(messages[0]["message"], "The selected team does not belong to this organization.")
        self.assertEqual(messages[0]["field"], "team")
        self.assertIsNone(Note.objects.get(pk=self.note["id"]).team_id)
