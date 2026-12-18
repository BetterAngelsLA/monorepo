from datetime import datetime
from typing import List, Optional, cast

import strawberry
import strawberry_django
from django.db.models import Exists, OuterRef, Q, QuerySet
from organizations.models import OrganizationUser
from strawberry import ID, UNSET, Info, Maybe, auto
from strawberry_django.auth.utils import get_current_user

from accounts.models import User
from accounts.types import OrganizationType, UserType
from clients.types import ClientProfileType
from common.graphql.types import (
    AttachmentInterface,
    LocationInput,
    LocationType,
    NonBlankString,
    make_in_filter,
)
from common.models import Attachment
from notes import selectors as note_selectors
from notes.enums import ServiceRequestTypeEnum
from tasks.types import TaskType
from teams.types import TeamType

from . import models


@strawberry_django.order_type(models.OrganizationService, one_of=False)
class OrganizationServiceOrdering:
    id: auto
    priority: auto


@strawberry_django.order_type(models.OrganizationServiceCategory, one_of=False)
class OrganizationServiceCategoryOrdering:
    id: auto
    priority: auto


@strawberry_django.type(
    models.OrganizationService,
    pagination=True,
    ordering=OrganizationServiceOrdering,
)
class OrganizationServiceType:
    id: auto
    category: Optional["OrganizationServiceCategoryType"]
    priority: auto
    label: auto


@strawberry_django.type(
    models.OrganizationServiceCategory,
    pagination=True,
    ordering=OrganizationServiceCategoryOrdering,
)
class OrganizationServiceCategoryType:
    id: auto
    name: auto
    priority: auto
    services: list[OrganizationServiceType]


@strawberry_django.type(models.ServiceRequest, pagination=True)
class ServiceRequestType:
    id: ID
    service: Optional[OrganizationServiceType]
    status: auto
    due_by: auto
    completed_on: auto
    client_profile: ClientProfileType | None
    created_by: UserType
    created_at: auto


@strawberry_django.input(models.ServiceRequest)
class CreateServiceRequestInput:
    service_id: Optional[ID]
    status: auto
    service_other: Optional[str]
    client_profile: ID | None


@strawberry_django.input(models.ServiceRequest)
class CreateNoteServiceRequestInput:
    service_id: Optional[ID]
    service_other: Optional[str]
    note_id: ID
    service_request_type: ServiceRequestTypeEnum


@strawberry_django.input(models.ServiceRequest, partial=True)
class UpdateServiceRequestInput:
    id: ID
    service_other: Optional[str]
    status: auto
    due_by: auto


@strawberry.input
class RemoveNoteServiceRequestInput:
    service_request_id: ID
    note_id: ID
    service_request_type: ServiceRequestTypeEnum


@strawberry_django.order_type(models.Note, one_of=False)
class NoteOrder:
    id: auto
    interacted_at: auto


@strawberry_django.filter_type(models.Note)
class NoteFilter:
    client_profile: ID | None
    created_by: ID | None
    is_submitted: auto

    authors = make_in_filter("created_by", ID)
    organizations = make_in_filter("organization", ID)
    team_ids = make_in_filter("team", ID)

    @strawberry_django.filter_field
    def search(self, queryset: QuerySet, info: Info, value: Optional[str], prefix: str) -> Q:
        if value is None:
            return Q()

        search_terms = value.split()
        query = Q()

        for term in search_terms:
            query &= (
                Q(client_profile__first_name__icontains=term)
                | Q(client_profile__last_name__icontains=term)
                | Q(public_details__icontains=term)
            )

        return query


@strawberry_django.type(
    models.Note,
    pagination=True,
    filters=NoteFilter,
    ordering=NoteOrder,
)
class NoteType:
    id: ID
    client_profile: Optional[ClientProfileType]
    created_at: auto
    created_by: Optional[UserType]
    interacted_at: auto
    is_submitted: auto
    location: Optional[LocationType]
    organization: OrganizationType
    provided_services: List[ServiceRequestType]
    public_details: auto
    purpose: auto
    requested_services: List[ServiceRequestType]
    tasks: list[TaskType]
    team: Optional[TeamType]

    # Deprecated alias for ``team``.  Shipped app builds select
    # ``currentTeam``, so both names resolve the same FK until those builds
    # have rolled over.  Delete this field, not ``team``.
    current_team: Optional[TeamType] = strawberry_django.field(field_name="team", deprecation_reason="Use team instead")

    @strawberry_django.field(
        annotate={
            "_can_edit": lambda info: note_selectors.can_edit_case(info.context.request.user),
        }
    )
    def user_can_edit(self, root: models.Note) -> bool:
        return bool(getattr(root, "_can_edit", False))

    @strawberry_django.field(
        annotate={
            "_private_details": lambda info: note_selectors.private_details_case(info.context.request.user),
        }
    )
    def private_details(self, root: models.Note) -> Optional[str]:
        return root._private_details


# --- Nested inputs for note creation/update ---


@strawberry.input
class CreateNoteServiceInput:
    """A service to attach to a note (either by existing service ID or custom 'other' label)."""

    service_id: Optional[ID] = None
    service_other: Optional[str] = None


@strawberry.input
class CreateNoteTaskInput:
    """A task to create, or — when ``id`` is set — to update on the note.

    Omitting ``id`` creates.  A payload with no ids at all is a legacy
    replace-all: older builds send the whole list without ids, so the note's
    tasks are still deleted and recreated for them.
    """

    id: Optional[ID] = None
    summary: str
    # ``Maybe`` so an in-place update can tell "leave it alone" (omitted) from
    # "clear it" (explicit null); ``Optional`` collapses both to ``None``.
    description: Maybe[str | None] = UNSET
    status: Optional[int] = None  # Task.Status int choices (0=TO_DO, 1=IN_PROGRESS, 2=COMPLETED)
    team_id: Maybe[ID | None]
    assignee_id: Maybe[ID | None]


@strawberry.input
class UpdateNoteInput:
    """
    Input for updating a note with all nested relations.
    Omitted fields are left unchanged — UNSET for the plain ``Optional``
    fields, absent (``None``) for the ``Maybe`` ones. Nested task items carrying
    an ``id`` are updated in place, items without one are created, and the tasks
    the payload no longer names are deleted (a payload with no ids is a legacy
    replace-all).
    """

    id: ID
    purpose: Optional[NonBlankString] = strawberry.UNSET
    team_id: Maybe[ID | None]
    public_details: Optional[str] = strawberry.UNSET
    private_details: Optional[str] = strawberry.UNSET
    is_submitted: Optional[bool] = strawberry.UNSET
    interacted_at: Optional[datetime] = strawberry.UNSET

    # Nested relations (replace-all when provided)
    location: Optional[LocationInput] = strawberry.UNSET
    provided_services: Optional[List[CreateNoteServiceInput]] = strawberry.UNSET
    requested_services: Optional[List[CreateNoteServiceInput]] = strawberry.UNSET
    tasks: Optional[List[CreateNoteTaskInput]] = strawberry.UNSET


@strawberry_django.input(models.Note)
class UpdateNoteLocationInput:
    id: ID
    location: LocationInput


@strawberry_django.input(models.Note)
class RevertNoteInput:
    id: ID
    revert_before_timestamp: datetime


@strawberry.input
class CreateNoteInput:
    """
    Input for creating a note with all nested relations atomically.

    ``organizationId`` is required (the acting org, ADR 0001 §5): authority is
    ``require_can(ADD)`` at it and the row is stamped with it.  The nested
    relations stay optional, so a caller may omit location/services/tasks — but
    never the organization.
    """

    # Core note fields
    purpose: Optional[str] = None
    team_id: Maybe[ID | None]
    public_details: Optional[str] = ""
    private_details: Optional[str] = ""
    client_profile: Optional[ID] = None
    is_submitted: Optional[bool] = False
    interacted_at: Optional[datetime] = None

    # The acting org (ADR 0001 §5, RFC 0003 slice 2): authority is
    # ``require_can`` at this org and the created row's ``organization``.
    organization_id: ID

    # Nested relations
    location: Optional[LocationInput] = None
    provided_services: Optional[List[CreateNoteServiceInput]] = None
    requested_services: Optional[List[CreateNoteServiceInput]] = None
    tasks: Optional[List[CreateNoteTaskInput]] = None


@strawberry_django.filter_type(User)
class InteractionAuthorFilter:
    @strawberry_django.filter_field
    def search(self, queryset: QuerySet, info: Info, value: Optional[str], prefix: str) -> Q:
        if value is None:
            return Q()

        search_terms = value.split()
        query = Q()

        for term in search_terms:
            query &= Q(first_name__icontains=term) | Q(last_name__icontains=term) | Q(middle_name__icontains=term)

        return query


@strawberry_django.order_type(User, one_of=False)
class InteractionAuthorOrder:
    first_name: auto
    last_name: auto
    id: auto


@strawberry_django.type(
    User,
    filters=InteractionAuthorFilter,
    ordering=InteractionAuthorOrder,
)
class InteractionAuthorType:
    id: ID
    first_name: auto
    last_name: auto
    middle_name: auto

    @classmethod
    def get_queryset(cls, queryset: QuerySet[User], info: Info) -> QuerySet[User]:
        """Active members of the caller's organizations, for read-side author filters.

        This backs author/assignee filter pickers, not a write field: note
        creation stamps ``created_by`` from the caller and accepts no author
        input. Any active member is a valid filter value even without current
        ``note.add`` authority; the field's ``Note.ADD`` gate still controls
        who can query the roster. The union across all caller organizations
        matches lists that filter by several organizations. Non-members remain
        excluded.
        """
        current_user = cast(User, get_current_user(info))
        caller_org_ids = current_user.organizations_organization.values("pk")

        return queryset.filter(
            Exists(
                OrganizationUser.objects.filter(
                    user=OuterRef("pk"),
                    organization_id__in=caller_org_ids,
                )
            ),
            is_active=True,
        ).order_by("first_name", "last_name", "id")


# Data Import


@strawberry_django.input(models.Note)
class ImportNoteDataInput:
    """Core note fields used by the import pipeline."""

    purpose: auto
    team_id: Maybe[ID | None]
    public_details: auto
    private_details: auto
    client_profile: ID | None
    is_submitted: auto
    interacted_at: auto


@strawberry_django.input(models.NoteDataImport)
class CreateNoteDataImportInput:
    source_file: str
    notes: str


@strawberry_django.input(models.NoteImportRecord)
class ImportNoteInput:
    import_job_id: auto
    source_id: auto
    source_name: auto
    raw_data: auto
    note: ImportNoteDataInput
    # The acting org (ADR 0001 §5): the import is creating a note, so it must
    # name the org whose note-add authority and row scope it uses.
    organization_id: ID


# Output types for note import
@strawberry_django.type(models.NoteDataImport)
class NoteDataImportType:
    id: auto
    imported_at: auto
    source_file: auto
    notes: auto
    imported_by: auto


@strawberry_django.type(models.NoteImportRecord)
class NoteImportRecordType:
    id: auto
    source_id: auto
    source_name: auto
    success: auto
    error_message: auto
    created_at: auto
    note: Optional[NoteType]
    raw_data: auto


@strawberry_django.type(Attachment, pagination=True)
class NoteAttachmentType(AttachmentInterface):
    pass


@strawberry.input
class NoteAttachmentUploadItemInput:
    ref_id: str
    filename: str
    content_type: str


@strawberry.input
class GenerateNoteAttachmentUploadsInput:
    note_id: ID
    uploads: list[NoteAttachmentUploadItemInput]


@strawberry.input
class NoteAttachmentFromUploadInput:
    presigned_key: str
    upload_token: str
    filename: str
    content_type: str


@strawberry.type
class NoteAttachmentUploadsType:
    attachments: list[NoteAttachmentType]


@strawberry.input
class ResolveNoteAttachmentUploadsInput:
    note_id: ID
    attachments: list[NoteAttachmentFromUploadInput]
