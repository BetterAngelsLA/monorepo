import datetime
from functools import reduce
from operator import and_, or_
from typing import Optional, Union

import strawberry
import strawberry_django
from django.db.models import Q, QuerySet
from strawberry import ID, Info, auto

from accounts.types import CurrentUserType, UserType
from clients.enums import (
    AdaAccommodationEnum,
    LanguageEnum,
    LivingSituationEnum,
    PreferredCommunicationEnum,
)
from common.graphql.types import (
    LocationInput,
    LocationType,
    NonBlankString,
    PhoneNumberInput,
    PhoneNumberType,
    make_in_filter,
)
from hmis.enums import (
    HmisDobQualityEnum,
    HmisGenderEnum,
    HmisNameQualityEnum,
    HmisRaceEnum,
    HmisSsnQualityEnum,
    HmisSuffixEnum,
    HmisVeteranStatusEnum,
)
from hmis.models import HmisClientProfile, HmisNote
from notes.enums import ServiceRequestTypeEnum
from notes.models import ServiceRequest
from notes.types import ServiceRequestType
from tasks.types import TaskType


@strawberry.type
class HmisLoginError:
    message: str
    field: Optional[str] = None


@strawberry.type
class HmisLoginSuccess:
    user: CurrentUserType


HmisLoginResult = Union[HmisLoginSuccess, HmisLoginError]


@strawberry_django.filter_type(HmisClientProfile, lookups=True)
class HmisClientProfileFilter:
    @strawberry_django.filter_field
    def search(
        self,
        queryset: QuerySet,
        info: Info,
        value: Optional[str],
        prefix: str,
    ) -> tuple[QuerySet[HmisClientProfile], Q]:
        if value is None:
            return queryset, Q()

        search_terms = value.split()

        searchable_fields = [
            "alias",
            "first_name",
            "hmis_id",
            "last_name",
            "name_middle",
            "personal_id",
            "unique_identifier",
        ]

        # Build queries for direct fields
        direct_queries = [
            reduce(or_, [Q(**{f"{field}__istartswith": term}) for field in searchable_fields]) for term in search_terms
        ]
        direct_query = reduce(and_, direct_queries) if direct_queries else Q()

        combined_query = direct_query

        return queryset.filter(combined_query), Q()


@strawberry_django.order_type(HmisClientProfile, one_of=False)
class HmisClientProfileOrdering:
    id: auto
    first_name: auto
    last_name: auto
    added_date: auto
    last_updated: auto


@strawberry_django.type(HmisClientProfile)
class HmisClientProfileBaseType:
    # Client Fields
    alias: Optional[str]  # equivalent to BA `nickname``
    birth_date: Optional[datetime.date]  # equivalent to BA `date_of_birth`
    dob_quality: Optional[HmisDobQualityEnum]
    first_name: Optional[NonBlankString]
    last_name: Optional[NonBlankString]
    name_quality: Optional[HmisNameQualityEnum]
    ssn1: Optional[str]
    ssn2: Optional[str]
    ssn3: Optional[str]
    ssn_quality: Optional[HmisSsnQualityEnum]

    # Client Sub Fields
    gender: Optional[list[HmisGenderEnum]]  # different options from BA `gender`
    gender_identity_text: Optional[str]
    name_middle: Optional[NonBlankString]
    name_suffix: Optional[HmisSuffixEnum]
    race_ethnicity: Optional[list[HmisRaceEnum]]
    additional_race_ethnicity_detail: Optional[str]
    veteran: Optional[HmisVeteranStatusEnum]  # different options from BA `veteran_status`

    # BA Fields
    ada_accommodation: Optional[list[AdaAccommodationEnum]]
    address: auto
    california_id: auto
    email: Optional[NonBlankString]
    eye_color: auto
    hair_color: auto
    height_in_inches: auto
    important_notes: auto
    living_situation: Optional[LivingSituationEnum]
    mailing_address: auto
    marital_status: auto
    physical_description: auto
    place_of_birth: auto
    preferred_communication: Optional[list[PreferredCommunicationEnum]]
    preferred_language: auto
    pronouns: auto
    pronouns_other: auto
    residence_address: auto
    residence_geolocation: auto
    spoken_languages: Optional[list[LanguageEnum]]
    unhoused_start_date: auto


@strawberry_django.type(
    HmisClientProfile,
    filters=HmisClientProfileFilter,
    ordering=HmisClientProfileOrdering,
    pagination=True,
)
class HmisClientProfileType(HmisClientProfileBaseType):
    id: ID
    profile_photo: auto
    # HMIS Fields
    hmis_id: Optional[str]
    personal_id: Optional[str]
    unique_identifier: Optional[str]
    added_date: Optional[datetime.datetime]
    last_updated: Optional[datetime.datetime]
    age: Optional[int]
    phone_numbers: Optional[list[PhoneNumberType]]  # type: ignore
    created_by: Optional[UserType]


@strawberry_django.input(HmisClientProfile, partial=True)
class CreateHmisClientProfileInput:
    """Link a client the device already created in Clarity.

    A client's values (name, date of birth, SSN, gender, ...) are Clarity's and
    are never accepted here — this carries only the identifiers needed to
    attach BetterAngels data (notes, tasks, service requests) to the client.
    """

    hmis_id: str
    unique_identifier: str


@strawberry_django.input(HmisClientProfile, partial=True)
class UpdateHmisClientProfileInput(HmisClientProfileBaseType):
    id: ID
    gender: list[HmisGenderEnum]
    race_ethnicity: list[HmisRaceEnum]
    veteran: Optional[HmisVeteranStatusEnum]
    phone_numbers: Optional[list[PhoneNumberInput]]


@strawberry_django.filter_type(HmisNote, lookups=True)
class HmisNoteFilter:
    hmis_client_profile: Optional[ID]
    client_hmis_id: Optional[str]
    created_by: Optional[ID]
    authors = make_in_filter("created_by", ID)

    @strawberry_django.filter_field
    def search(self, queryset: QuerySet, info: Info, value: Optional[str], prefix: str) -> Q:
        if value is None:
            return Q()

        search_terms = value.split()
        query = Q()

        for term in search_terms:
            q_search = Q(
                Q(hmis_client_profile__first_name__icontains=term)
                | Q(hmis_client_profile__last_name__icontains=term)
                | Q(title__icontains=term)
                | Q(note__icontains=term)
            )

            query &= q_search

        return Q(query)


@strawberry_django.order_type(HmisNote, one_of=False)
class HmisNoteOrdering:
    id: auto
    added_date: auto
    last_updated: auto
    date: auto


@strawberry.type
class HmisProgramType:
    id: str
    name: str
    enable_notes: Optional[int] = 0


@strawberry.type
class HmisClientProgramType:
    id: str
    program: HmisProgramType


@strawberry_django.type(HmisNote, filters=HmisNoteFilter, ordering=HmisNoteOrdering)
class HmisNoteType:
    id: ID
    hmis_id: str
    # The Clarity client id this note belongs to. Callers that need the client
    # read it from Clarity with this id; there is no nested local client type.
    client_hmis_id: str
    hmis_client_profile: HmisClientProfileType

    added_date: Optional[datetime.datetime]
    last_updated: Optional[datetime.datetime]

    title: auto
    note: auto
    date: Optional[datetime.date]
    client_program: Optional[HmisClientProgramType]
    ref_client_program: Optional[str]

    tasks: Optional[list[TaskType]]
    created_by: Optional[UserType]
    location: Optional[LocationType]

    requested_services: Optional[list[ServiceRequestType]]
    provided_services: Optional[list[ServiceRequestType]]


@strawberry_django.input(ServiceRequest)
class CreateHmisNoteServiceRequestInput:
    hmis_note_id: ID
    service_id: Optional[ID]
    service_other: Optional[str]
    service_request_type: ServiceRequestTypeEnum


@strawberry.input
class RemoveHmisNoteServiceRequestInput:
    service_request_id: ID
    hmis_note_id: ID
    service_request_type: ServiceRequestTypeEnum


@strawberry_django.input(HmisNote)
class CreateHmisNoteInput:
    """Link a note the device already created in Clarity.

    The note's content (title, body, date, program) lives in Clarity and is
    never accepted here — this carries only the identifiers needed to attach
    BetterAngels data (a location, tasks, service requests) to it.
    """

    hmis_id: str
    # The client's Clarity id, not a local row: a client first seen through
    # Clarity has no local row until someone works with them.
    client_hmis_id: str
    # Only used when the client has no local link row yet (see
    # ``HmisClientProfile.unique_identifier``).
    client_unique_identifier: Optional[str] = None


@strawberry.type
class ProgramEnrollmentType:
    id: str
    client_id: str
    ref_client_program: str


@strawberry_django.input(HmisNote)
class UpdateHmisNoteInput:
    id: ID
    title: Optional[str]
    note: Optional[str]
    date: Optional[datetime.date]
    ref_client_program: Optional[str]


@strawberry_django.input(HmisNote)
class UpdateHmisNoteLocationInput:
    id: ID
    location: LocationInput
