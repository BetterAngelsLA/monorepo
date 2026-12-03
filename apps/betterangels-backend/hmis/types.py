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
from hmis.models import HmisClientProfile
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


@strawberry.type
class HmisNoteLocationType:
    """One note's location, for the places map.

    The note id is the whole of it: the map draws these and reads the note's
    date from Clarity, so nothing about the note is copied here.
    """

    note_hmis_id: str
    client_hmis_id: str
    location: Optional[LocationType]
    created_at: datetime.datetime


@strawberry.type
class HmisNoteLinkagesType:
    """What BetterAngels holds about one Clarity note.

    Not a note type: there is no note here. Clarity owns the note's title, body,
    date and program, and the app reads those from Clarity. This is only the
    attachments we own — a location, the services recorded against it, and the
    tasks that hang off it.
    """

    location: Optional[LocationType]
    provided_services: list[ServiceRequestType]
    requested_services: list[ServiceRequestType]
    tasks: list[TaskType]


@strawberry_django.input(ServiceRequest)
class CreateHmisNoteServiceRequestInput:
    client_hmis_id: str
    note_hmis_id: str
    service_id: Optional[ID]
    service_other: Optional[str]
    service_request_type: ServiceRequestTypeEnum


@strawberry.input
class RemoveHmisNoteServiceRequestInput:
    note_hmis_id: str
    service_request_id: ID


@strawberry.input
class HmisNoteLinkInput:
    """Names one Clarity note, for the endpoints that only touch linkages."""

    client_hmis_id: str
    note_hmis_id: str


@strawberry.input
class HmisNoteLocationInput:
    client_hmis_id: str
    note_hmis_id: str
    location: LocationInput


@strawberry.type
class ProgramEnrollmentType:
    id: str
    client_id: str
    ref_client_program: str
