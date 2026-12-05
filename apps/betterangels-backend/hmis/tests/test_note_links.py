from django.db import IntegrityError, transaction
from django.test import TestCase
from model_bakery import baker
from organizations.models import Organization

from hmis.models import HmisNoteLocation, HmisNoteServiceRequest
from notes.enums import ServiceRequestStatusEnum, ServiceRequestTypeEnum
from notes.models import ServiceRequest


class HmisNoteLocationTestCase(TestCase):
    def setUp(self) -> None:
        self.organization = baker.make(Organization)

    def test_a_note_has_one_location(self) -> None:
        """Writing a note's location is an upsert, so a second row is a bug."""
        baker.make(HmisNoteLocation, note_hmis_id="note-1", organization=self.organization)

        with transaction.atomic(), self.assertRaises(IntegrityError):
            baker.make(HmisNoteLocation, note_hmis_id="note-1", organization=self.organization)

    def test_two_notes_at_the_same_place_are_two_rows(self) -> None:
        """The unique key is the note, not the location."""
        first = baker.make(HmisNoteLocation, note_hmis_id="note-1", organization=self.organization)
        second = baker.make(
            HmisNoteLocation,
            note_hmis_id="note-2",
            location=first.location,
            client_hmis_id=first.client_hmis_id,
            organization=self.organization,
        )

        self.assertNotEqual(first.pk, second.pk)


class HmisNoteServiceRequestTestCase(TestCase):
    def setUp(self) -> None:
        self.organization = baker.make(Organization)

    def test_a_service_is_recorded_against_a_note_once(self) -> None:
        link = baker.make(HmisNoteServiceRequest, note_hmis_id="note-1", organization=self.organization)

        with transaction.atomic(), self.assertRaises(IntegrityError):
            baker.make(
                HmisNoteServiceRequest,
                note_hmis_id="note-1",
                service_request=link.service_request,
                organization=self.organization,
            )

    def test_a_links_type_says_which_list_it_belongs_to(self) -> None:
        """A service request has no provided/requested of its own.

        The link carries it, because the same request can be recorded on one
        note as provided work and on another as a request.
        """
        provided = baker.make(ServiceRequest, status=ServiceRequestStatusEnum.COMPLETED)
        requested = baker.make(ServiceRequest, status=ServiceRequestStatusEnum.TO_DO)
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id="note-1",
            service_request=provided,
            service_request_type=ServiceRequestTypeEnum.PROVIDED,
            organization=self.organization,
        )
        baker.make(
            HmisNoteServiceRequest,
            note_hmis_id="note-1",
            service_request=requested,
            service_request_type=ServiceRequestTypeEnum.REQUESTED,
            organization=self.organization,
        )

        links = HmisNoteServiceRequest.objects.filter(note_hmis_id="note-1")

        self.assertEqual(
            list(
                links.filter(service_request_type=ServiceRequestTypeEnum.PROVIDED).values_list(
                    "service_request_id", flat=True
                )
            ),
            [provided.pk],
        )
        self.assertEqual(
            list(
                links.filter(service_request_type=ServiceRequestTypeEnum.REQUESTED).values_list(
                    "service_request_id", flat=True
                )
            ),
            [requested.pk],
        )
