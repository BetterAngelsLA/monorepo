from typing import Any, Iterable, cast

import requests
import strawberry
import strawberry_django
from django.contrib.auth import login as django_login
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, models, transaction
from organizations.models import Organization
from strawberry import ID, asdict
from strawberry.permission import BasePermission
from strawberry.schema_directive import Location as DirectiveLocation
from strawberry.schema_directive import schema_directive
from strawberry.types import Info
from strawberry_django.auth.utils import get_current_user
from strawberry_django.mutations import resolvers
from strawberry_django.pagination import OffsetPaginated

from accounts.models import User
from accounts.types import CurrentUserType
from betterangels_backend import settings
from common.constants import HMIS_SESSION_KEY_NAME
from common.errors import UnauthenticatedGQLError
from common.graphql.decorators import (
    apply_schema_directives_and_permissions_to_all_fields,
)
from common.graphql.types import DeletedObjectType, LocationType
from common.models import Location, PhoneNumber
from common.permissions.utils import IsAuthenticated
from hmis.models import (
    HmisClientProfile,
    HmisNoteLocation,
    HmisNoteServiceRequest,
    HmisUserLink,
)
from hmis.services import CannotProvisionHmisUser, ensure_hmis_user, fetch_clarity_identity
from hmis.tenancy import client_is_linked_to_another_organization
from notes.enums import ServiceRequestStatusEnum, ServiceRequestTypeEnum
from notes.models import ServiceRequest
from notes.types import ServiceRequestType
from notes.utils.note_utils import get_service_args
from tasks.models import Task
from tasks.types import TaskType

from .api_bridge import HmisApiBridge
from .types import (
    CreateHmisClientProfileInput,
    CreateHmisNoteServiceRequestInput,
    HmisClientProfileType,
    HmisLoginError,
    HmisLoginResult,
    HmisLoginSuccess,
    HmisNoteLinkagesType,
    HmisNoteLinkInput,
    HmisNoteLocationInput,
    HmisNoteLocationType,
    RemoveHmisNoteServiceRequestInput,
    UpdateHmisClientProfileInput,
)

# One message for every rejection so the endpoint cannot report whether a
# Clarity user is linked to a BetterAngels account.
INVALID_HMIS_SESSION = "Invalid credentials or HMIS login failed"

#: Width of the identifier columns on `HmisClientProfile`.
HMIS_IDENTIFIER_MAX_LENGTH = 50

# Clarity answers `Vary: User-Agent` and serves an "unsupported browser" page to
# unfamiliar agents, so the verification request has to look like the client
# that signed in. This is the same string the app's WebView sends.


# Custom schema directive to mark HMIS operations
@schema_directive(locations=[DirectiveLocation.FIELD_DEFINITION])
class HmisDirective:
    """Mark a field as an HMIS operation"""

    pass


HMIS_NOTE_ID_MAX_LENGTH = 50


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


def _hmis_organization_ids(info: Info) -> list[int]:
    """The organizations whose linkage rows this session can reach.

    HMIS users are members of the organization that mirrors their Clarity
    agency, so a caller's own memberships are the tenant boundary: a row can
    only be read or changed by a session that could have written it.
    """
    user = cast(User, get_current_user(info))

    return list(user.organizations_organization.values_list("id", flat=True))


def _hmis_organization(info: Info) -> Organization:
    """The organization to stamp on a new linkage row.

    Prefer the organization that mirrors a Clarity agency: a user can belong to
    several, and `first()` over an unordered relation would stamp the same note
    under a different organization from run to run.
    """
    user = cast(User, get_current_user(info))

    organization = (
        user.organizations_organization.filter(profile__hmis_agency_id__isnull=False).order_by("id").first()
        or user.organizations_organization.order_by("id").first()
    )
    if organization is None:
        raise ValidationError("No organization to attach the link to")

    return organization


class IsHmisAuthenticated(BasePermission):
    message: str = "You must be logged in to HMIS to access this resource."

    def has_permission(self, source: Any, info: Info, **kwargs: Any) -> bool:
        IsAuthenticated().has_permission(source, info, **kwargs)

        request = info.context["request"]

        # Check if user authenticated with HMIS via login mutation
        if not request.session.get(HMIS_SESSION_KEY_NAME):
            raise UnauthenticatedGQLError(message=self.message)

        return True


@apply_schema_directives_and_permissions_to_all_fields(
    directives=[HmisDirective],
    permission_classes=[IsHmisAuthenticated],
)
@strawberry.type
class Query:
    """HMIS-scoped queries. All operations require HMIS authentication."""

    @strawberry_django.field
    def hmis_client_profile(self, info: Info, id: ID) -> HmisClientProfileType:
        try:
            hmis_client_profile = HmisClientProfile.objects.get(pk=id)
        except HmisClientProfile.DoesNotExist:
            raise ObjectDoesNotExist(f"Client Profile matching ID {id} could not be found.")

        if not hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge = HmisApiBridge(info=info)
        client_data = hmis_api_bridge.get_client(hmis_client_profile.hmis_id)

        client_data.pop("unique_identifier")
        client_data.pop("hmis_id")

        hmis_client_profile = resolvers.update(info, hmis_client_profile, {**client_data})

        return cast(HmisClientProfileType, hmis_client_profile)

    hmis_client_profiles: OffsetPaginated[HmisClientProfileType] = strawberry_django.offset_paginated()

    @strawberry_django.field
    def hmis_note_locations(self, info: Info, client_hmis_id: str) -> list[HmisNoteLocationType]:
        """Every note of this client that has a location recorded against it.

        Only ours: the notes themselves are Clarity's and are read from Clarity.
        """
        return cast(
            list[HmisNoteLocationType],
            list(
                HmisNoteLocation.objects.filter(
                    client_hmis_id=client_hmis_id,
                    organization_id__in=_hmis_organization_ids(info),
                )
                .select_related("location", "location__address")
                .order_by("-created_at")
            ),
        )

    @strawberry_django.field
    def hmis_note_linkages(self, info: Info, client_hmis_id: str, note_hmis_id: str) -> HmisNoteLinkagesType:
        """Everything BetterAngels holds about one Clarity note.

        The note itself is Clarity's and is read from Clarity. This is only the
        attachments we own, so a note that has none needs no row anywhere.
        """
        organization_ids = _hmis_organization_ids(info)

        location_link = (
            HmisNoteLocation.objects.select_related("location")
            .filter(
                client_hmis_id=client_hmis_id,
                note_hmis_id=note_hmis_id,
                organization_id__in=organization_ids,
            )
            .first()
        )

        links = list(
            HmisNoteServiceRequest.objects.filter(note_hmis_id=note_hmis_id, organization_id__in=organization_ids)
            .select_related("service_request", "service_request__service")
            .order_by("created_at")
        )

        location = None
        if location_link is not None and location_link.location is not None:
            location = cast(LocationType, location_link.location)

        return HmisNoteLinkagesType(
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
            tasks=cast(
                list[TaskType],
                list(
                    Task.objects.filter(hmis_note_hmis_id=note_hmis_id, organization_id__in=organization_ids)
                    .select_related("organization", "created_by", "assignee", "team")
                    .order_by("created_at")
                ),
            ),
        )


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
    def create_hmis_client_profile(self, info: Info, data: CreateHmisClientProfileInput) -> HmisClientProfileType:
        """Link a client the device already created directly in Clarity.

        No outbound call and no client values: the device owns the Clarity
        write (and its program enrolment), and Clarity remains the only place
        the client's details live. This stores the identifiers that let
        BetterAngels data hang off the client.
        """
        hmis_id = data.hmis_id.strip()
        unique_identifier = data.unique_identifier.strip()

        if not hmis_id:
            raise ValidationError("Missing Client hmis_id")
        if not unique_identifier:
            # Both columns are unique and non-null: an empty identifier would
            # let the first client through and fail every client after it.
            raise ValidationError("Missing Client unique_identifier")

        # The columns are 50 characters. Over-long input would raise DataError
        # after the client already exists in Clarity, which the caller cannot
        # recover from.
        if len(hmis_id) > HMIS_IDENTIFIER_MAX_LENGTH:
            raise ValidationError("Client hmis_id is too long")
        if len(unique_identifier) > HMIS_IDENTIFIER_MAX_LENGTH:
            raise ValidationError("Client unique_identifier is too long")

        # Idempotent: the device retries this after a Clarity write that already
        # succeeded, and a second row would be a duplicate client. Look it up by
        # `hmis_id` alone — a combined lookup can match the row that owns
        # `unique_identifier` first and block a client that already has a row.
        existing = HmisClientProfile.objects.filter(hmis_id=hmis_id).first()
        if existing is not None:
            # A retry has to send the pair it linked with. Accepting a different
            # identifier would record the wrong one and break every note keyed
            # on the real Clarity identifier.
            if existing.unique_identifier != unique_identifier:
                raise ValidationError("Client identifier does not match the linked client")

            return cast(HmisClientProfileType, existing)

        # An identifier owned by a different client must not silently repoint
        # that client's notes and tasks at this one.
        if HmisClientProfile.objects.filter(unique_identifier=unique_identifier).exists():
            raise ValidationError("Client identifier already linked")

        try:
            # The savepoint matters: catching IntegrityError without one would
            # leave the surrounding transaction unusable.
            with transaction.atomic():
                hmis_client_profile = resolvers.create(
                    info,
                    HmisClientProfile,
                    {
                        "hmis_id": hmis_id,
                        "unique_identifier": unique_identifier,
                        "created_by": get_current_user(info),
                    },
                )
        except IntegrityError:
            # Either a concurrent retry won the race, or Clarity handed us a
            # `unique_identifier` that already belongs to a different link.
            raced = HmisClientProfile.objects.filter(
                models.Q(hmis_id=hmis_id) | models.Q(unique_identifier=unique_identifier)
            ).first()
            if raced is None:
                raise ValidationError("Could not link the client")

            if raced.hmis_id != hmis_id:
                # The identifier is taken by another client: returning that row
                # would silently point this client's notes at someone else.
                raise ValidationError("Client identifier already linked")

            return cast(HmisClientProfileType, raced)

        return cast(HmisClientProfileType, hmis_client_profile)

    @strawberry_django.mutation
    def update_hmis_client_profile(self, info: Info, data: UpdateHmisClientProfileInput) -> HmisClientProfileType:
        try:
            hmis_client_profile = HmisClientProfile.objects.get(pk=data.id)
        except HmisClientProfile.DoesNotExist:
            raise ObjectDoesNotExist(f"Client Profile matching ID {id} could not be found.")

        hmis_api_bridge = HmisApiBridge(info=info)

        data_dict = strawberry.asdict(data)
        phone_numbers = data_dict.pop("phone_numbers", []) or []
        assert isinstance(phone_numbers, Iterable)

        data_dict["hmis_id"] = hmis_client_profile.hmis_id

        client_data = hmis_api_bridge.update_client(data_dict)
        client_data.pop("hmis_id")

        content_type = ContentType.objects.get_for_model(HmisClientProfile)
        for phone_number in phone_numbers:
            PhoneNumber.objects.create(
                content_type=content_type,
                object_id=hmis_client_profile.id,
                number=phone_number["number"],
                is_primary=phone_number["is_primary"],
            )

        hmis_client_profile = resolvers.update(info, hmis_client_profile, {**data_dict, **client_data})

        return cast(HmisClientProfileType, hmis_client_profile)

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
            organization = _hmis_organization(info)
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
        link = HmisNoteLocation.objects.filter(
            client_hmis_id=data.client_hmis_id,
            note_hmis_id=data.note_hmis_id,
            organization_id__in=_hmis_organization_ids(info),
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

        # The note id is Clarity-wide, so a location link already records which
        # client the note belongs to; a different client id is a caller mistake,
        # not a second attachment. A link owned by another organization means
        # the note is not this caller's to attach services to.
        location_link = HmisNoteLocation.objects.filter(note_hmis_id=data.note_hmis_id).first()

        if location_link is not None and location_link.organization_id not in _hmis_organization_ids(info):
            raise ValidationError("Note is linked to another organization")

        if location_link is not None and location_link.client_hmis_id != data.client_hmis_id:
            raise ValidationError("Note is linked to a different client")

        # A note another agency has recorded services against but never gave a
        # location to would pass the checks above; the service links are the
        # only tenancy signal it carries.
        foreign_service_link = (
            HmisNoteServiceRequest.objects.filter(note_hmis_id=data.note_hmis_id)
            .exclude(organization_id__in=_hmis_organization_ids(info))
            .exists()
        )
        if foreign_service_link:
            raise ValidationError("Note is linked to another organization")

        with transaction.atomic():
            user = cast(User, get_current_user(info))

            # A note without a location link yet leaves the client the only
            # tenancy signal we hold.
            if client_is_linked_to_another_organization(user, data.client_hmis_id):
                raise ValidationError("Client is linked to another organization")

            # The organization namespaces a free-text "other" service and is the
            # tenant of the link row; a standard service carries its own
            # OrganizationService. Resolving the user's own org rather than their
            # Caseworker group matters because an HMIS user holds no Caseworker
            # role.
            organization = _hmis_organization(info)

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
                service_request=service_request,
                service_request_type=ServiceRequestTypeEnum(service_request_type),
            )

            return cast(ServiceRequestType, service_request)

    @strawberry_django.mutation
    def remove_hmis_note_service_request(
        self, info: Info, data: RemoveHmisNoteServiceRequestInput
    ) -> DeletedObjectType:
        _require_clarity_id(data.note_hmis_id, "Note hmis_id")

        if not str(data.service_request_id).isdigit():
            raise ValidationError("Invalid service request id")

        link = HmisNoteServiceRequest.objects.filter(
            note_hmis_id=data.note_hmis_id,
            service_request_id=int(data.service_request_id),
            organization_id__in=_hmis_organization_ids(info),
        ).first()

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

        organization_ids = _hmis_organization_ids(info)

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
