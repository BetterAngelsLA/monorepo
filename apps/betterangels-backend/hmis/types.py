import datetime
from typing import Optional, Union

import strawberry
import strawberry_django
from strawberry import ID

from accounts.types import CurrentUserType
from common.graphql.types import (
    LocationInput,
    LocationType,
)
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

    note_hmis_id: str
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
    # Optional for older app builds; when present the link must match it.
    client_hmis_id: Optional[str] = None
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
