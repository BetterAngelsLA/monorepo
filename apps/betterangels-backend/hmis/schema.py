from typing import Any, cast

import requests
import strawberry
import strawberry_django
from django.contrib.auth import login as django_login
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, transaction
from django.db.models import QuerySet
from strawberry import asdict
from strawberry.permission import BasePermission
from strawberry.schema_directive import Location as DirectiveLocation
from strawberry.schema_directive import schema_directive
from strawberry.types import Info
from strawberry_django.auth.utils import get_current_user
from strawberry_django.mutations import resolvers

from accounts.models import User
from accounts.types import CurrentUserType
from betterangels_backend import settings
from common.constants import HMIS_SESSION_KEY_NAME
from common.errors import UnauthenticatedGQLError
from common.graphql.decorators import (
    apply_schema_directives_and_permissions_to_all_fields,
)
from common.graphql.types import DeletedObjectType, LocationType
from common.models import Location
from common.permissions.utils import IsAuthenticated
from hmis.models import (
    HmisNoteLocation,
    HmisNoteServiceRequest,
    HmisUserLink,
)
from hmis.services import CannotProvisionHmisUser, ensure_hmis_user, fetch_clarity_identity
from hmis.tenancy import (
    client_is_linked_to_another_organization,
    hmis_organization,
    hmis_organization_ids,
)
from notes.enums import ServiceRequestStatusEnum, ServiceRequestTypeEnum
from notes.models import ServiceRequest
from notes.types import ServiceRequestType
from notes.utils.note_utils import get_service_args
from tasks.models import Task
from tasks.types import TaskType

from .types import (
    CreateHmisNoteServiceRequestInput,
    HmisLoginError,
    HmisLoginResult,
    HmisLoginSuccess,
    HmisNoteLinkagesType,
    HmisNoteLinkInput,
    HmisNoteLocationInput,
    HmisNoteLocationType,
    RemoveHmisNoteServiceRequestInput,
)

# One message for every rejection so the endpoint cannot report whether a
# Clarity user is linked to a BetterAngels account.
INVALID_HMIS_SESSION = "Invalid credentials or HMIS login failed"


# Custom schema directive to mark HMIS operations
@schema_directive(locations=[DirectiveLocation.FIELD_DEFINITION])
class HmisDirective:
    """Mark a field as an HMIS operation"""

    pass


HMIS_NOTE_ID_MAX_LENGTH = 50

#: Interim bound on a client's location rows. The map is the consumer and it
#: cannot use a page token (it would only loop), so the response itself is
#: bounded until the query takes a viewport. The count endpoint tells the client
#: when this cap was hit.
HMIS_NOTE_LOCATIONS_MAX = 500
HMIS_NOTE_LINKAGES_BULK_MAX = 200


def _note_locations_queryset(info: Info, client_hmis_id: str) -> QuerySet:
    """The caller's located notes for one Clarity client.

    Rows whose Location was deleted are not pins: they must not consume the
    map cap or inflate its truncation count. Tenancy is the organization scope.
    """
    return HmisNoteLocation.objects.filter(
        client_hmis_id=client_hmis_id,
        location__isnull=False,
        location__point__isnull=False,
        organization_id__in=hmis_organization_ids(_caller(info)),
    )


def _require_clarity_id(value: str, what: str) -> None:
    """Reject an id the link columns cannot hold.

    The ids come from Clarity and are stored in `max_length=50` columns, so an
    over-long or blank one would reach the INSERT as a `DataError` — a 500 for
    input the caller can see and fix.
    """
    if not value:
        raise ValidationError(f"Missing {what}")

    if len(value) > HMIS_NOTE_ID_MAX_LENGTH:
        raise ValidationError(f"{what} is too long")


def _caller(info: Info) -> User:
    return cast(User, get_current_user(info))


class IsHmisAuthenticated(BasePermission):
    message: str = "You must be logged in to HMIS to access this resource."

    def has_permission(self, source: Any, info: Info, **kwargs: Any) -> bool:
        IsAuthenticated().has_permission(source, info, **kwargs)

        request = info.context["request"]

        # Check if user authenticated with HMIS via login mutation
        if not request.session.get(HMIS_SESSION_KEY_NAME):
            raise UnauthenticatedGQLError(message=self.message)

        return True


def _hmis_note_linkages_bulk(
    info: Info,
    client_hmis_id: str,
    note_hmis_ids: list[str],
) -> dict[str, HmisNoteLinkagesType]:
    """One set of queries for every requested note, grouped by note id."""
    unique_ids = list(dict.fromkeys(note_hmis_ids))
    if not unique_ids:
        return {}

    if len(unique_ids) > HMIS_NOTE_LINKAGES_BULK_MAX:
        raise ValidationError(f"At most {HMIS_NOTE_LINKAGES_BULK_MAX} note ids can be requested at once.")

    _require_clarity_id(client_hmis_id, "Client hmis_id")
    for note_id in unique_ids:
        _require_clarity_id(note_id, "Note hmis_id")

    organization_ids = hmis_organization_ids(_caller(info))

    locations = (
        HmisNoteLocation.objects.select_related("location", "location__address")
        .filter(
            client_hmis_id=client_hmis_id,
            note_hmis_id__in=unique_ids,
            organization_id__in=organization_ids,
        )
        .order_by("note_hmis_id", "-created_at")
    )
    location_by_note: dict[str, HmisNoteLocation] = {}
    for location_row in locations:
        location_by_note.setdefault(location_row.note_hmis_id, location_row)

    links_by_note: dict[str, list[HmisNoteServiceRequest]] = {note_id: [] for note_id in unique_ids}
    for link in (
        HmisNoteServiceRequest.objects.filter(
            note_hmis_id__in=unique_ids,
            client_hmis_id=client_hmis_id,
            organization_id__in=organization_ids,
        )
        .select_related("service_request", "service_request__service")
        .order_by("note_hmis_id", "created_at")
    ):
        links_by_note[link.note_hmis_id].append(link)

    tasks_by_note: dict[str, list[Task]] = {note_id: [] for note_id in unique_ids}
    for task in (
        Task.objects.filter(
            hmis_note_hmis_id__in=unique_ids,
            client_hmis_id=client_hmis_id,
            organization_id__in=organization_ids,
        )
        .select_related("organization", "created_by", "assignee", "team")
        .order_by("hmis_note_hmis_id", "created_at")
    ):
        if task.hmis_note_hmis_id:
            tasks_by_note[task.hmis_note_hmis_id].append(task)

    result: dict[str, HmisNoteLinkagesType] = {}
    for note_id in unique_ids:
        links = links_by_note[note_id]
        location_link = location_by_note.get(note_id)
        location = (
            cast(LocationType, location_link.location)
            if location_link is not None and location_link.location is not None
            else None
        )

        result[note_id] = HmisNoteLinkagesType(
            note_hmis_id=note_id,
            location=location,
            provided_services=[
                cast(ServiceRequestType, link.service_request)
                for link in links
                if link.service_request_type == ServiceRequestTypeEnum.PROVIDED
            ],
            requested_services=[
                cast(ServiceRequestType, link.service_request)
                for link in links
                if link.service_request_type == ServiceRequestTypeEnum.REQUESTED
            ],
            tasks=cast(list[TaskType], tasks_by_note[note_id]),
        )

    return result


def _hmis_note_linkages(info: Info, client_hmis_id: str, note_hmis_id: str) -> HmisNoteLinkagesType:
    return _hmis_note_linkages_bulk(info, client_hmis_id, [note_hmis_id])[note_hmis_id]


@apply_schema_directives_and_permissions_to_all_fields(
    directives=[HmisDirective],
    permission_classes=[IsHmisAuthenticated],
)
@strawberry.type
class Query:
    """HMIS-scoped queries. All operations require HMIS authentication."""

    @strawberry_django.field
    def hmis_note_locations(self, info: Info, client_hmis_id: str) -> list[HmisNoteLocationType]:
        """The newest located notes of this client, capped for the map.

        Only ours: the notes themselves are Clarity's and are read from Clarity.
        ``hmis_note_locations_count`` reports the full set so the map can say
        when the cap hid pins.
        """
        return cast(
            list[HmisNoteLocationType],
            list(
                _note_locations_queryset(info, client_hmis_id)
                .select_related("location", "location__address")
                .order_by("-created_at", "-id")[:HMIS_NOTE_LOCATIONS_MAX]
            ),
        )

    @strawberry_django.field
    def hmis_note_locations_count(self, info: Info, client_hmis_id: str) -> int:
        """How many located notes this client has, including capped-away rows."""
        return _note_locations_queryset(info, client_hmis_id).count()

    @strawberry_django.field
    def hmis_note_linkages(self, info: Info, client_hmis_id: str, note_hmis_id: str) -> HmisNoteLinkagesType:
        """Everything BetterAngels holds about one Clarity note."""
        return _hmis_note_linkages(info, client_hmis_id, note_hmis_id)

    @strawberry_django.field
    def hmis_note_linkages_bulk(
        self,
        info: Info,
        client_hmis_id: str,
        note_hmis_ids: list[str],
    ) -> list[HmisNoteLinkagesType]:
        """The same linked attachments for several notes in one request.

        The notes tab needs the location/services for every visible card; one
        query per card would turn a page render into N round trips.
        """
        return list(_hmis_note_linkages_bulk(info, client_hmis_id, note_hmis_ids).values())


@apply_schema_directives_and_permissions_to_all_fields(
    directives=[HmisDirective],
    permission_classes=[IsHmisAuthenticated],
    exclude_permissions=["hmis_session_link"],
)
@strawberry.type
class Mutation:
    """HMIS-scoped mutations. All operations require HMIS authentication."""

    @strawberry.mutation
    def hmis_session_link(self, info: Info, cookies: str) -> HmisLoginResult:
        """
        Exchange the Clarity session on the device for a Django session.

        Only the session cookie crosses: the HMIS password never reaches this
        server, and the backend replays the cookie against Clarity rather than
        taking the client's word for who is calling.

        Clarity is the identity provider: a Clarity user seen for the first time
        is provisioned here (a link, a BetterAngels user keyed by Clarity's
        email, and membership of the organization mirroring their agency).
        """
        request = info.context["request"]
        hmis_rest_url = getattr(settings, "HMIS_REST_URL", None)

        if not hmis_rest_url:
            raise ValidationError("HMIS_REST_URL must be configured in settings")

        try:
            identity = fetch_clarity_identity(hmis_rest_url, cookies.strip())
        except requests.RequestException:
            raise ValidationError("Could not reach HMIS to verify the session")

        if identity is None:
            return HmisLoginError(message=INVALID_HMIS_SESSION)

        def provision() -> HmisUserLink:
            return ensure_hmis_user(
                hmis_user_id=identity.hmis_user_id,
                email=identity.email,
                first_name=identity.first_name,
                last_name=identity.last_name,
                agency_id=identity.agency_id,
                agency_name=identity.agency_name,
            )

        try:
            link = provision()
        except CannotProvisionHmisUser:
            return HmisLoginError(message=INVALID_HMIS_SESSION)
        except IntegrityError, ValidationError:
            # A concurrent first login raced us — for the link row, or for the
            # organization it creates. Either way the winner has committed by
            # the time the loser gets here, so one retry joins them instead of
            # surfacing a 500 for two people signing in at once.
            try:
                link = provision()
            except CannotProvisionHmisUser, IntegrityError, ValidationError:
                return HmisLoginError(message=INVALID_HMIS_SESSION)

        if not link.user.is_active:
            return HmisLoginError(message=INVALID_HMIS_SESSION)

        user = link.user
        backend = settings.AUTHENTICATION_BACKENDS[0]
        django_login(request, user, backend=backend)
        request.session[HMIS_SESSION_KEY_NAME] = True
        link.save(update_fields=["verified_at"])

        return HmisLoginSuccess(user=cast(CurrentUserType, user))

    @strawberry_django.mutation
    def upsert_hmis_note_location(self, info: Info, data: HmisNoteLocationInput) -> LocationType:
        """Record where a note was written, or move it.

        An upsert against the Clarity note id, because there is no note row to
        create first and no reason for a second call to fail: saving the same
        note's location twice should update it.
        """
        _require_clarity_id(data.note_hmis_id, "Note hmis_id")
        _require_clarity_id(data.client_hmis_id, "Client hmis_id")

        with transaction.atomic():
            organization = hmis_organization(_caller(info))
            user = cast(User, get_current_user(info))

            # A client another agency has already written about is theirs. Without
            # this, any session that knew the client id could plant a location row
            # against one of that agency's note ids, and the unique note id would
            # then keep the real owner from ever linking that note.
            if client_is_linked_to_another_organization(user, data.client_hmis_id):
                raise ValidationError("Client is linked to another organization")

            existing = HmisNoteLocation.objects.select_for_update().filter(note_hmis_id=data.note_hmis_id).first()

            # Note ids are Clarity-wide and the note id column is unique, so a row
            # that already exists is another agency's; adopting it would hand them
            # this caller's location.
            if existing is not None and existing.organization_id != organization.id:
                raise ValidationError("Note is linked to another organization")

            # A row that already exists belongs to the client it was written for;
            # accepting a different one here would move another client's note to
            # this caller's client.
            if existing is not None and existing.client_hmis_id != data.client_hmis_id:
                raise ValidationError("Note is linked to a different client")

            location_data = cast(dict[str, Any], asdict(data)["location"])
            location = Location.get_or_create_location(location_data)

            if existing is None:
                try:
                    # Its own savepoint: the failed INSERT aborts the enclosing
                    # transaction, and the recovery update cannot run inside an
                    # aborted one.
                    with transaction.atomic():
                        HmisNoteLocation.objects.create(
                            organization=organization,
                            note_hmis_id=data.note_hmis_id,
                            client_hmis_id=data.client_hmis_id,
                            location=location,
                            created_by=user,
                        )
                except IntegrityError:
                    # Two first saves for the same note can both see no row; the
                    # unique note id rejects the loser, which then becomes an
                    # update rather than a 500. The winner is re-read without an
                    # organization filter: a filter that matched nothing would
                    # report success for a location that was never written, and
                    # the winner may be another agency's row.
                    winner = HmisNoteLocation.objects.filter(note_hmis_id=data.note_hmis_id).first()

                    if winner is None:
                        raise

                    if winner.organization_id != organization.id:
                        raise ValidationError("Note is linked to another organization")

                    winner.location = location
                    winner.save(update_fields=["location", "updated_at"])
            else:
                existing.location = location
                existing.save(update_fields=["location", "updated_at"])

            return cast(LocationType, location)

    @strawberry_django.mutation
    def delete_hmis_note_location(self, info: Info, data: HmisNoteLinkInput) -> DeletedObjectType:
        _require_clarity_id(data.note_hmis_id, "Note hmis_id")
        _require_clarity_id(data.client_hmis_id, "Client hmis_id")

        link = HmisNoteLocation.objects.filter(
            client_hmis_id=data.client_hmis_id,
            note_hmis_id=data.note_hmis_id,
            organization_id__in=hmis_organization_ids(_caller(info)),
        ).first()

        if link is None:
            raise ObjectDoesNotExist("This note has no location recorded.")

        link_id = link.pk
        link.delete()

        return DeletedObjectType(id=link_id)

    @strawberry_django.mutation
    def create_hmis_note_service_request(
        self, info: Info, data: CreateHmisNoteServiceRequestInput
    ) -> ServiceRequestType:
        _require_clarity_id(data.note_hmis_id, "Note hmis_id")
        _require_clarity_id(data.client_hmis_id, "Client hmis_id")

        user = _caller(info)
        organization_ids = hmis_organization_ids(user)

        # The note id is Clarity-wide, so a location link already records which
        # client the note belongs to; a different client id is a caller mistake,
        # not a second attachment. A link owned by another organization means
        # the note is not this caller's to attach services to.
        location_link = HmisNoteLocation.objects.filter(note_hmis_id=data.note_hmis_id).first()

        if location_link is not None and location_link.organization_id not in organization_ids:
            raise ValidationError("Note is linked to another organization")

        if location_link is not None and location_link.client_hmis_id != data.client_hmis_id:
            raise ValidationError("Note is linked to a different client")

        # A note another agency has recorded services against but never gave a
        # location to would pass the checks above; the service links are the
        # only tenancy signal it carries.
        foreign_service_link = (
            HmisNoteServiceRequest.objects.filter(note_hmis_id=data.note_hmis_id)
            .exclude(organization_id__in=organization_ids)
            .exists()
        )
        if foreign_service_link:
            raise ValidationError("Note is linked to another organization")

        # The caller names the client on every write. If we already hold a
        # client for this note — from a location, another service or a task —
        # the submitted id must be that client. Otherwise a caller could plant
        # a service pill on another client's note the bulk read would then show.
        known_client_ids = set(
            HmisNoteServiceRequest.objects.filter(
                note_hmis_id=data.note_hmis_id,
                organization_id__in=organization_ids,
            )
            .exclude(client_hmis_id="")
            .values_list("client_hmis_id", flat=True)
        )
        known_client_ids.update(
            Task.objects.filter(
                hmis_note_hmis_id=data.note_hmis_id,
                organization_id__in=organization_ids,
            )
            .exclude(client_hmis_id="")
            .values_list("client_hmis_id", flat=True)
        )
        if location_link is not None:
            known_client_ids.add(location_link.client_hmis_id)

        if known_client_ids and data.client_hmis_id not in known_client_ids:
            raise ValidationError("Note is linked to a different client")

        with transaction.atomic():
            # A note without a location link yet leaves the client the only
            # tenancy signal we hold.
            if client_is_linked_to_another_organization(user, data.client_hmis_id, organization_ids):
                raise ValidationError("Client is linked to another organization")

            # The organization namespaces a free-text "other" service and is the
            # tenant of the link row; a standard service carries its own
            # OrganizationService. Resolving the user's own org rather than their
            # Caseworker group matters because an HMIS user holds no Caseworker
            # role.
            organization = hmis_organization(user)

            service_request_data = asdict(data)
            service_request_type = str(service_request_data.pop("service_request_type"))
            note_hmis_id = str(service_request_data.pop("note_hmis_id"))
            service_request_data.pop("client_hmis_id")

            service_args = get_service_args(service_request_data, organization)

            service_request = resolvers.create(
                info,
                ServiceRequest,
                {
                    **service_request_data,
                    **service_args,
                    "status": (
                        ServiceRequestStatusEnum.TO_DO
                        if service_request_type == ServiceRequestTypeEnum.REQUESTED
                        else ServiceRequestStatusEnum.COMPLETED
                    ),
                    "created_by": user,
                },
            )

            HmisNoteServiceRequest.objects.create(
                organization=organization,
                note_hmis_id=note_hmis_id,
                client_hmis_id=data.client_hmis_id,
                service_request=service_request,
                service_request_type=ServiceRequestTypeEnum(service_request_type),
            )

            return cast(ServiceRequestType, service_request)

    @strawberry_django.mutation
    def remove_hmis_note_service_request(
        self, info: Info, data: RemoveHmisNoteServiceRequestInput
    ) -> DeletedObjectType:
        client_hmis_id = (data.client_hmis_id or "").strip()
        if client_hmis_id:
            _require_clarity_id(client_hmis_id, "Client hmis_id")
        _require_clarity_id(data.note_hmis_id, "Note hmis_id")

        if not str(data.service_request_id).isdigit():
            raise ValidationError("Invalid service request id")

        filters = {
            "note_hmis_id": data.note_hmis_id,
            "service_request_id": int(data.service_request_id),
            "organization_id__in": hmis_organization_ids(_caller(info)),
        }
        if client_hmis_id:
            filters["client_hmis_id"] = client_hmis_id

        link = HmisNoteServiceRequest.objects.filter(**filters).first()

        if link is None:
            raise ObjectDoesNotExist("This service is not recorded against that note.")

        link_id = link.pk
        link.delete()

        return DeletedObjectType(id=link_id)

    @strawberry_django.mutation
    def unlink_hmis_note(self, info: Info, data: HmisNoteLinkInput) -> DeletedObjectType:
        """Drop everything we hold about a note that is going away.

        Deleting a note in Clarity cannot cascade to us — there is no parent row
        to cascade from — so the caller says so explicitly. Tasks go with the
        note, as they did when they hung off a note row; the service requests
        themselves stay, because they are real records about the client.
        """
        _require_clarity_id(data.note_hmis_id, "Note hmis_id")
        _require_clarity_id(data.client_hmis_id, "Client hmis_id")

        organization_ids = hmis_organization_ids(_caller(info))

        with transaction.atomic():
            HmisNoteLocation.objects.filter(
                client_hmis_id=data.client_hmis_id,
                note_hmis_id=data.note_hmis_id,
                organization_id__in=organization_ids,
            ).delete()
            HmisNoteServiceRequest.objects.filter(
                note_hmis_id=data.note_hmis_id, organization_id__in=organization_ids
            ).delete()
            # Tasks are org-scoped BetterAngels records, so only the caller's own
            # organizations' tasks go with the note; the note id alone would let
            # any HMIS session delete another agency's work.
            Task.objects.filter(
                hmis_note_hmis_id=data.note_hmis_id,
                organization_id__in=organization_ids,
            ).delete()

        # `DeletedObject.id` is an Int, and the Clarity note id is an opaque
        # string: casting it here would raise after the delete committed, so a
        # non-numeric id reports 0 rather than failing a completed unlink.
        deleted_id = int(data.note_hmis_id) if data.note_hmis_id.isdigit() else 0

        return DeletedObjectType(id=deleted_id)
