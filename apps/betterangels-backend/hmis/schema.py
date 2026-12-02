from typing import Any, Dict, Iterable, cast

import requests
import strawberry
import strawberry_django
from django.contrib.auth import login as django_login
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, models, transaction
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
from common.graphql.types import DeletedObjectType
from common.models import Location, PhoneNumber
from common.permissions.utils import IsAuthenticated
from hmis.models import HmisClientProfile, HmisNote, HmisUserLink
from hmis.services import CannotProvisionHmisUser, ensure_hmis_user, fetch_clarity_identity
from notes.enums import ServiceRequestStatusEnum, ServiceRequestTypeEnum
from notes.models import ServiceRequest
from notes.types import ServiceRequestType
from notes.utils.note_utils import get_service_args

from .api_bridge import HmisApiBridge
from .types import (
    CreateHmisClientProfileInput,
    CreateHmisNoteInput,
    CreateHmisNoteServiceRequestInput,
    HmisClientProfileType,
    HmisClientProgramType,
    HmisLoginError,
    HmisLoginResult,
    HmisLoginSuccess,
    HmisNoteType,
    HmisProgramType,
    ProgramEnrollmentType,
    RemoveHmisNoteServiceRequestInput,
    UpdateHmisClientProfileInput,
    UpdateHmisNoteInput,
    UpdateHmisNoteLocationInput,
)

# One message for every rejection so the endpoint cannot report whether a
# Clarity user is linked to a BetterAngels account.
INVALID_HMIS_SESSION = "Invalid credentials or HMIS login failed"

#: Width of the identifier columns on `HmisClientProfile`.
HMIS_IDENTIFIER_MAX_LENGTH = 50


def _raise_if_identifier_too_long(value: str, field: str) -> None:
    """Reject an id the column cannot hold.

    The device sends Clarity ids before we know their width; without this the
    insert raises `DataError` after Clarity already has the record, which the
    caller cannot recover from.
    """
    if len(value) > HMIS_IDENTIFIER_MAX_LENGTH:
        raise ValidationError(f"{field} is too long")


# Clarity answers `Vary: User-Agent` and serves an "unsupported browser" page to
# unfamiliar agents, so the verification request has to look like the client
# that signed in. This is the same string the app's WebView sends.


# Custom schema directive to mark HMIS operations
@schema_directive(locations=[DirectiveLocation.FIELD_DEFINITION])
class HmisDirective:
    """Mark a field as an HMIS operation"""

    pass


class IsHmisAuthenticated(BasePermission):
    message: str = "You must be logged in to HMIS to access this resource."

    def has_permission(self, source: Any, info: Info, **kwargs: Any) -> bool:
        IsAuthenticated().has_permission(source, info, **kwargs)

        request = info.context["request"]

        # Check if user authenticated with HMIS via login mutation
        if not request.session.get(HMIS_SESSION_KEY_NAME):
            raise UnauthenticatedGQLError(message=self.message)

        return True


def _get_client_program(program_data: dict[str, Any]) -> HmisClientProgramType:
    return HmisClientProgramType(id=program_data["id"], program=HmisProgramType(**program_data["program"]))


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
    def hmis_note(self, info: Info, id: ID) -> HmisNoteType:
        try:
            hmis_note = HmisNote.objects.get(pk=id)
        except HmisNote.DoesNotExist:
            raise ObjectDoesNotExist(f"Note matching ID {id} could not be found.")

        if not hmis_note.hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge = HmisApiBridge(info=info)

        note_data = hmis_api_bridge.get_note(
            client_hmis_id=hmis_note.hmis_client_profile.hmis_id,
            note_hmis_id=hmis_note.hmis_id,
        )

        client_program = (
            _get_client_program(program_data) if (program_data := note_data.pop("client_program", None)) else None
        )

        hmis_note = resolvers.update(info, hmis_note, {**note_data})

        hmis_note.client_program = client_program  # type: ignore

        return cast(HmisNoteType, hmis_note)

    hmis_notes: OffsetPaginated[HmisNoteType] = strawberry_django.offset_paginated()

    @strawberry.field()
    def hmis_client_programs(
        self,
        info: Info,
        client_id: ID,
    ) -> list[HmisClientProgramType]:
        try:
            client_hmis_id = HmisClientProfile.objects.get(pk=client_id).hmis_id
        except HmisClientProfile.DoesNotExist:
            raise ObjectDoesNotExist(f"Client Profile matching ID {id} could not be found.")

        if not client_hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge = HmisApiBridge(info=info)

        client_programs = hmis_api_bridge.get_client_programs(client_hmis_id=client_hmis_id)

        return [_get_client_program(p) for p in client_programs["items"]]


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
        _raise_if_identifier_too_long(hmis_id, "Client hmis_id")
        _raise_if_identifier_too_long(unique_identifier, "Client unique_identifier")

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
    def create_hmis_note(self, info: Info, data: CreateHmisNoteInput) -> HmisNoteType:
        """Link a note the device already created directly in Clarity.

        No outbound call: the device owns the Clarity write. This only stores
        the local record that tasks, service requests and a location attach to,
        keyed by the Clarity note id the create response returned.

        The client is identified by its Clarity id and linked on demand — a
        client first seen in Clarity has no local row until someone works with
        them, and requiring one would mean refusing to note a real client.
        """
        if not data.hmis_id:
            raise ValidationError("Missing Note hmis_id")

        _raise_if_identifier_too_long(data.hmis_id, "Note hmis_id")

        # A retry after a later step failed re-sends the same Clarity note id,
        # and the column is unique. A note linked to a different client must
        # not be handed back, or its location, tasks and services would attach
        # to the wrong client.
        existing = HmisNote.objects.filter(hmis_id=data.hmis_id).first()
        if existing is not None:
            if existing.hmis_client_profile_id != hmis_client_profile.pk:
                raise ValidationError("Note is linked to a different client")

            return cast(HmisNoteType, existing)

        if not data.client_hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_client_profile = HmisClientProfile.objects.filter(hmis_id=data.client_hmis_id).first()

        if hmis_client_profile is None:
            if not data.client_unique_identifier:
                raise ValidationError("Client is not linked yet and no unique_identifier was provided")

            hmis_client_profile = resolvers.create(
                info,
                HmisClientProfile,
                {
                    "hmis_id": data.client_hmis_id,
                    "unique_identifier": data.client_unique_identifier,
                    "created_by": get_current_user(info),
                },
            )

        hmis_note = resolvers.create(
            info,
            HmisNote,
            {
                "hmis_id": data.hmis_id,
                "hmis_client_profile": hmis_client_profile,
                "created_by": get_current_user(info),
            },
        )

        return cast(HmisNoteType, hmis_note)

    @strawberry_django.mutation
    def update_hmis_note(self, info: Info, data: UpdateHmisNoteInput) -> HmisNoteType:
        try:
            hmis_note = HmisNote.objects.get(pk=data.id)
        except HmisNote.DoesNotExist:
            raise ObjectDoesNotExist(f"Note matching ID {id} could not be found.")

        # The edit screen still prefills from the local row, which no longer
        # holds note content, so a blank body here means "unknown", not "clear
        # it" — writing it would wipe the note in Clarity. Refuse until the
        # edit screen reads its content from Clarity.
        if data.note is not None and not data.note.strip():
            raise ValidationError("Refusing to replace a note body with an empty one")

        hmis_api_bridge = HmisApiBridge(info=info)

        if not hmis_note.hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        note_data = hmis_api_bridge.update_note(
            client_hmis_id=hmis_note.hmis_client_profile.hmis_id,
            note_hmis_id=hmis_note.hmis_id,
            data=data,
        )

        client_program = (
            _get_client_program(program_data) if (program_data := note_data.pop("client_program", None)) else None
        )

        hmis_note = resolvers.update(info, hmis_note, {**note_data})

        hmis_note.client_program = client_program  # type: ignore

        return cast(HmisNoteType, hmis_note)

    @strawberry_django.mutation
    def delete_hmis_note(self, info: Info, id: ID) -> DeletedObjectType:
        try:
            hmis_note = HmisNote.objects.get(pk=id)
        except HmisNote.DoesNotExist:
            raise ObjectDoesNotExist(f"Note matching ID {id} could not be found.")

        if not hmis_note.hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge = HmisApiBridge(info=info)
        hmis_api_bridge.delete_note(
            client_hmis_id=hmis_note.hmis_client_profile.hmis_id,
            note_hmis_id=hmis_note.hmis_id,
        )

        note_id = hmis_note.id
        hmis_note.delete()

        return DeletedObjectType(id=note_id)

    @strawberry_django.mutation
    def create_hmis_client_program(self, info: Info, client_id: int, program_hmis_id: int) -> ProgramEnrollmentType:
        try:
            hmis_client_profile = HmisClientProfile.objects.get(pk=client_id)
        except HmisClientProfile.DoesNotExist:
            raise ObjectDoesNotExist(f"Client Profile matching ID {id} could not be found.")

        if not hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge = HmisApiBridge(info=info)

        enrollment_data = hmis_api_bridge.create_client_program(
            client_hmis_id=hmis_client_profile.hmis_id,
            program_hmis_id=program_hmis_id,
        )

        return ProgramEnrollmentType(
            id=enrollment_data["id"],
            client_id=enrollment_data["ref_client"],
            ref_client_program=enrollment_data["ref_program"],
        )

    @strawberry_django.mutation
    def update_hmis_note_location(self, info: Info, data: UpdateHmisNoteLocationInput) -> HmisNoteType:
        with transaction.atomic():
            hmis_note = HmisNote.objects.get(id=data.id)

            location_data: Dict[str, Any] = strawberry.asdict(data)["location"]  # type: ignore[assignment]
            location = Location.get_or_create_location(location_data)
            hmis_note = resolvers.update(
                info,
                hmis_note,
                {"location": location},
            )

            return cast(HmisNoteType, hmis_note)

    @strawberry_django.mutation
    def create_hmis_note_service_request(
        self, info: Info, data: CreateHmisNoteServiceRequestInput
    ) -> ServiceRequestType:
        with transaction.atomic():
            user = cast(User, get_current_user(info))

            # The organization is only used to namespace a free-text "other"
            # service; a standard service carries its own OrganizationService.
            # Resolving the user's own org rather than their Caseworker group
            # matters because an HMIS user holds no Caseworker role.
            # Prefer the organization that mirrors a Clarity agency: a user can
            # belong to several, and `first()` over an unordered relation would
            # namespace the same free-text label under a different organization
            # from run to run.
            organization = (
                user.organizations_organization.filter(profile__hmis_agency_id__isnull=False).order_by("id").first()
                or user.organizations_organization.order_by("id").first()
            )
            if organization is None:
                raise ValidationError("No organization to attach the service to")

            service_request_data = asdict(data)
            service_request_type = str(service_request_data.pop("service_request_type"))
            hmis_note_id = str(service_request_data.pop("hmis_note_id"))
            hmis_note = HmisNote.objects.get(pk=hmis_note_id)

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

            if service_request_type == ServiceRequestTypeEnum.PROVIDED:
                hmis_note.provided_services.add(service_request)
            elif service_request_type == ServiceRequestTypeEnum.REQUESTED:
                hmis_note.requested_services.add(service_request)
            else:
                raise NotImplementedError

            return cast(ServiceRequestType, service_request)

    @strawberry_django.mutation
    def remove_hmis_note_service_request(self, info: Info, data: RemoveHmisNoteServiceRequestInput) -> HmisNoteType:
        with transaction.atomic():
            hmis_note = HmisNote.objects.get(pk=data.hmis_note_id)

            service_request = ServiceRequest.objects.get(id=data.service_request_id)

            if data.service_request_type == ServiceRequestTypeEnum.REQUESTED:
                hmis_note.requested_services.remove(service_request)
            elif data.service_request_type == ServiceRequestTypeEnum.PROVIDED:
                hmis_note.provided_services.remove(service_request)
            else:
                raise NotImplementedError

            return cast(HmisNoteType, hmis_note)
