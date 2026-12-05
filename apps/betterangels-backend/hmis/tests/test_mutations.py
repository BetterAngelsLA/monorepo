from unittest import skip
from unittest.mock import ANY

from django.test import override_settings
from model_bakery import baker
from organizations.models import Organization

from accounts.models import OrganizationProfile
from common.models import Location
from hmis.models import HmisClientProfile, HmisNote
from hmis.tests.utils import HmisNoteBaseTestCase
from notes.models import OrganizationService, ServiceRequest
from test_utils.vcr_config import scrubbed_vcr


@skip("not implemented")
@override_settings(HMIS_HOST="example.com", HMIS_REST_URL="https://example.com")
class HmisNoteMutationTests(HmisNoteBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.hmis_client_profile = baker.make(HmisClientProfile, hmis_id="388")

    @scrubbed_vcr.use_cassette("test_create_hmis_note_mutation.yaml")
    def test_create_hmis_note_mutation(self) -> None:
        variables = {
            "hmisClientProfileId": str(self.hmis_client_profile.pk),
            "title": "pitle",
            "note": "pote",
            "date": "2010-10-10",
        }
        response = self._create_hmis_note_fixture(variables)
        note = response["data"]["createHmisNote"]

        expected = {
            "id": ANY,
            "hmisId": "517",
            "hmisClientProfile": {
                "id": str(self.hmis_client_profile.pk),
                "hmisId": self.hmis_client_profile.hmis_id,
                "firstName": self.hmis_client_profile.first_name,
                "lastName": self.hmis_client_profile.last_name,
            },
            "title": "pitle",
            "note": "pote",
            "date": "2010-10-10",
            "location": None,
            "providedServices": [],
            "requestedServices": [],
            "addedDate": "2025-11-25T01:37:07+00:00",
            "lastUpdated": "2025-11-25T01:37:07+00:00",
            "refClientProgram": None,
            "clientProgram": None,
            "createdBy": {
                "id": str(self.org_1_case_manager_1.pk),
                "firstName": self.org_1_case_manager_1.first_name,
                "lastName": self.org_1_case_manager_1.last_name,
                "organizations": [{"id": ANY, "name": "org_1"}],
            },
        }

        self.assertEqual(expected, note)

    @scrubbed_vcr.use_cassette("test_create_hmis_program_note_mutation.yaml")
    def test_create_hmis_program_note_mutation(self) -> None:
        variables = {
            "hmisClientProfileId": str(self.hmis_client_profile.pk),
            "title": "prog note title",
            "note": "prog note note",
            "date": "2011-11-11",
            "refClientProgram": "525",
        }
        response = self._create_hmis_note_fixture(variables)
        note = response["data"]["createHmisNote"]

        expected = {
            "id": ANY,
            "hmisId": "521",
            "hmisClientProfile": {
                "id": str(self.hmis_client_profile.pk),
                "hmisId": self.hmis_client_profile.hmis_id,
                "firstName": self.hmis_client_profile.first_name,
                "lastName": self.hmis_client_profile.last_name,
            },
            "title": "prog note title",
            "note": "prog note note",
            "date": "2011-11-11",
            "location": None,
            "providedServices": [],
            "requestedServices": [],
            "addedDate": "2025-11-25T02:01:19+00:00",
            "lastUpdated": "2025-11-25T02:01:19+00:00",
            "refClientProgram": "525",
            "clientProgram": {
                "id": "525",
                "program": {
                    "id": "2",
                    "name": "Housing Program 01",
                },
            },
            "createdBy": {
                "id": str(self.org_1_case_manager_1.pk),
                "firstName": self.org_1_case_manager_1.first_name,
                "lastName": self.org_1_case_manager_1.last_name,
                "organizations": [{"id": ANY, "name": "org_1"}],
            },
        }

        self.assertEqual(expected, note)

    @scrubbed_vcr.use_cassette("test_update_hmis_note_mutation.yaml")
    def test_update_hmis_note_mutation(self) -> None:
        hmis_note = baker.make(
            HmisNote,
            hmis_id="521",
            hmis_client_profile_id=self.hmis_client_profile.pk,
            title="prog note title",
            note="prog note note",
            date="2011-11-11",
            created_by=self.org_1_case_manager_1,
        )
        provided_services = [baker.make(ServiceRequest, service=OrganizationService.objects.first())]
        requested_services = [baker.make(ServiceRequest, service=OrganizationService.objects.last())]
        hmis_note.provided_services.set(provided_services)
        hmis_note.requested_services.set(requested_services)
        # TODO: remove after service cutover
        assert provided_services[0].service
        assert requested_services[0].service

        variables = {
            "id": str(hmis_note.pk),
            "title": "updated note title",
            "note": "updated note note",
            "date": "2012-12-12",
        }
        response = self._update_hmis_note_fixture(variables)
        note = response["data"]["updateHmisNote"]

        expected = {
            "id": ANY,
            "hmisId": "521",
            "hmisClientProfile": {
                "id": str(self.hmis_client_profile.pk),
                "hmisId": self.hmis_client_profile.hmis_id,
                "firstName": self.hmis_client_profile.first_name,
                "lastName": self.hmis_client_profile.last_name,
            },
            "title": "updated note title",
            "note": "updated note note",
            "date": "2012-12-12",
            "location": None,
            "providedServices": [
                {
                    "id": str(provided_services[0].pk),
                    "service": {
                        "id": str(provided_services[0].service.pk),
                        "label": provided_services[0].service.label,
                    },
                }
            ],
            "requestedServices": [
                {
                    "id": str(requested_services[0].pk),
                    "service": {
                        "id": str(requested_services[0].service.pk),
                        "label": requested_services[0].service.label,
                    },
                }
            ],
            "addedDate": "2025-11-25T02:01:19+00:00",
            "lastUpdated": "2025-11-25T02:04:24+00:00",
            "refClientProgram": "525",
            "clientProgram": {
                "id": "525",
                "program": {
                    "id": "2",
                    "name": "Housing Program 01",
                },
            },
            "createdBy": {
                "id": str(self.org_1_case_manager_1.pk),
                "firstName": self.org_1_case_manager_1.first_name,
                "lastName": self.org_1_case_manager_1.last_name,
                "organizations": [{"id": ANY, "name": "org_1"}],
            },
        }

        self.assertEqual(expected, note)

    def test_update_hmis_note_location_mutation(self) -> None:
        self._setup_hmis_session()
        self._setup_location()

        hmis_note = baker.make(HmisNote, _fill_optional=True)
        hmis_note_id = hmis_note.pk
        json_address_input, address_input = self._get_address_inputs()

        location = {
            "address": json_address_input,
            "point": self.point,
            "pointOfInterest": self.point_of_interest,
        }
        variables = {
            "id": hmis_note_id,
            "location": location,
        }

        expected_query_count = 19
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self._update_hmis_note_location_fixture(variables)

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

        updated_note_location = response["data"]["updateHmisNoteLocation"]["location"]
        self.assertEqual(updated_note_location["point"], self.point)
        self.assertEqual(updated_note_location["address"], expected_address)

        hmis_note = HmisNote.objects.get(id=hmis_note_id)
        self.assertIsNotNone(hmis_note.location)

        location = Location.objects.get(id=hmis_note.location.pk)  # type: ignore
        self.assertEqual(hmis_note, location.hmis_notes.first())

    def test_create_hmis_note_service_request_mutation(self) -> None:
        bag_svc = OrganizationService.objects.get(label="Bag(s)")
        hmis_note = baker.make(HmisNote, _fill_optional=True)

        variables = {
            "serviceId": str(bag_svc.pk),
            "hmisNoteId": str(hmis_note.id),
            "serviceRequestType": "PROVIDED",
        }

        initial_org_service_count = OrganizationService.objects.count()

        response = self._create_hmis_note_service_request_fixture(variables)
        self.assertEqual(initial_org_service_count, OrganizationService.objects.count())

        response_service_request = response["data"]["createHmisNoteServiceRequest"]
        service_request = ServiceRequest.objects.get(id=response_service_request["id"])

        assert service_request.service
        self.assertIn(service_request, hmis_note.provided_services.all())

        self.assertEqual(response_service_request["service"]["id"], str(bag_svc.pk))
        self.assertEqual(response_service_request["service"]["label"], bag_svc.label)

        self.assertEqual(service_request.service.pk, bag_svc.pk)
        self.assertEqual(service_request.service.label, bag_svc.label)
        self.assertEqual(service_request.service.category, bag_svc.category)

    def test_create_hmis_note_service_request_other_mutation(self) -> None:
        hmis_note = baker.make(HmisNote, _fill_optional=True)
        variables = {
            "serviceOther": "another service",
            "hmisNoteId": str(hmis_note.id),
            "serviceRequestType": "PROVIDED",
        }

        initial_org_service_count = OrganizationService.objects.count()

        response = self._create_hmis_note_service_request_fixture(variables)
        self.assertEqual(initial_org_service_count + 1, OrganizationService.objects.count())

        response_service_request = response["data"]["createHmisNoteServiceRequest"]
        service_request = ServiceRequest.objects.get(id=response_service_request["id"])

        assert service_request.service
        self.assertIn(service_request, hmis_note.provided_services.all())

        self.assertEqual(response_service_request["service"]["label"], "another service")

        self.assertEqual(service_request.service.label, "another service")
        self.assertIsNone(service_request.service.category)

    def test_remove_hmis_note_service_request_mutation(self) -> None:
        provided_services = [baker.make(ServiceRequest, service=OrganizationService.objects.first())]
        requested_services = [baker.make(ServiceRequest, service=OrganizationService.objects.last())]

        hmis_note = baker.make(HmisNote, _fill_optional=True)
        hmis_note.provided_services.set(provided_services)
        hmis_note.requested_services.set(requested_services)

        service_to_remove = provided_services[0]

        variables = {
            "serviceRequestId": str(service_to_remove.pk),
            "hmisNoteId": str(hmis_note.pk),
            "serviceRequestType": "PROVIDED",
        }

        self._remove_hmis_note_service_request_fixture(variables)

        self.assertNotIn(service_to_remove, hmis_note.provided_services.all())
        self.assertIn(requested_services[0], hmis_note.requested_services.all())
        self.assertEqual(hmis_note.provided_services.count(), 0)
        self.assertEqual(hmis_note.requested_services.count(), 1)


@override_settings(HMIS_HOST="example.com", HMIS_REST_URL="https://example.com")
class HmisNoteServiceRequestOrganizationTests(HmisNoteBaseTestCase):
    """A free-text service is namespaced under one of the caller's organizations.

    Workers can belong to several; the one that mirrors a Clarity agency is the
    one HMIS work belongs to, whatever order the memberships come back in.
    """

    def setUp(self) -> None:
        super().setUp()

        self.graphql_client.force_login(self.org_1_case_manager_1)

    def _mapped_organization(self) -> Organization:
        # Created after org_1, so a naive "first membership" would pick org_1.
        organization = baker.make(Organization)
        OrganizationProfile.objects.create(
            organization=organization,
            org_types=["hmis"],
            hmis_agency_id=1,
        )
        organization.add_user(self.org_1_case_manager_1)

        return organization

    def test_the_mapped_organization_wins_over_an_earlier_membership(self) -> None:
        mapped = self._mapped_organization()
        hmis_note = baker.make(HmisNote, _fill_optional=True)

        response = self._create_hmis_note_service_request_fixture(
            {
                "serviceOther": "Bus pass",
                "hmisNoteId": str(hmis_note.id),
                "serviceRequestType": "PROVIDED",
            }
        )

        service_request = ServiceRequest.objects.get(id=response["data"]["createHmisNoteServiceRequest"]["id"])

        assert service_request.service is not None
        self.assertEqual(service_request.service.organization, mapped)

    def test_a_caller_without_an_organization_is_rejected(self) -> None:
        hmis_note = baker.make(HmisNote, _fill_optional=True)
        for organization in self.org_1_case_manager_1.organizations_organization.all():
            organization.remove_user(self.org_1_case_manager_1)

        response = self._create_hmis_note_service_request_fixture(
            {
                "serviceOther": "Bus pass",
                "hmisNoteId": str(hmis_note.id),
                "serviceRequestType": "PROVIDED",
            }
        )
        payload = response["data"]["createHmisNoteServiceRequest"]

        self.assertEqual(payload["messages"][0]["message"], "No organization to attach the service to")
