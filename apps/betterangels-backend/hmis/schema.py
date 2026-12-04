import logging
from http.cookies import SimpleCookie
from typing import Any, Dict, Iterable, cast

import requests
import strawberry
import strawberry_django
from django.contrib.auth import get_user_model
from django.contrib.auth import login as django_login
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, transaction
from strawberry import ID, asdict
from strawberry.permission import BasePermission
from strawberry.schema_directive import Location as DirectiveLocation
from strawberry.schema_directive import schema_directive
from strawberry.types import Info
from strawberry_django.auth.utils import get_current_user
from strawberry_django.mutations import resolvers
from strawberry_django.pagination import OffsetPaginated

from accounts.selectors import resolve_permission_group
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
from hmis.services import CannotProvisionHmisUser, ensure_hmis_user
from notes.enums import ServiceRequestStatusEnum, ServiceRequestTypeEnum
from notes.groups import CASEWORKER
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

User = get_user_model()

# One message for every rejection so the endpoint cannot report whether a
# Clarity user is linked to a BetterAngels account.
INVALID_HMIS_SESSION = "Invalid credentials or HMIS login failed"

# Clarity answers `Vary: User-Agent` and serves an "unsupported browser" page to
# unfamiliar agents, so the verification request has to look like the client
# that signed in. This is the same string the app's WebView sends.
logger = logging.getLogger(__name__)

HMIS_BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)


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

        cookie_header = cookies.strip()
        if not cookie_header:
            return HmisLoginError(message=INVALID_HMIS_SESSION)

        cookie_dict = {key: morsel.value for key, morsel in SimpleCookie(cookie_header).items()}
        if not cookie_dict:
            return HmisLoginError(message=INVALID_HMIS_SESSION)

        try:
            response = requests.get(
                f"{hmis_rest_url.rstrip('/')}/api1/current-user",
                params={"fields": "id,email,first_name,last_name,agency.id,agency.name"},
                headers={
                    "Accept": "application/json, text/plain, */*",
                    "User-Agent": HMIS_BROWSER_USER_AGENT,
                },
                cookies=cookie_dict,
                timeout=10,
                # A redirect would replay the manually supplied session cookie
                # to whatever host the redirect names.
                allow_redirects=False,
            )
        except requests.RequestException:
            raise ValidationError("Could not reach HMIS to verify the session")

        if response.status_code != 200:
            logger.info("HMIS rejected the session: status=%s", response.status_code)
            return HmisLoginError(message=INVALID_HMIS_SESSION)

        try:
            # A 200 whose body is not the object we expect (HTML, a list, null)
            # must read as a rejected session, not an unhandled 500.
            payload = response.json()
            if not isinstance(payload, dict):
                return HmisLoginError(message=INVALID_HMIS_SESSION)
            hmis_user_id = int(payload.get("id") or 0)
            if hmis_user_id <= 0:
                # A body without an id is not a session. Treating it as id 0
                # would mint a link nobody owns and hand it to the next caller.
                return HmisLoginError(message=INVALID_HMIS_SESSION)
        except ValueError, TypeError, AttributeError:
            return HmisLoginError(message=INVALID_HMIS_SESSION)

        def text(value: object) -> str:
            """A Clarity string field, or empty when it is not a string."""
            return value.strip() if isinstance(value, str) else ""

        email = text(payload.get("email"))
        agency = payload.get("agency")
        if not isinstance(agency, dict):
            # Clarity returns an object here; anything else is treated as no
            # agency rather than raising outside the guard.
            agency = {}

        agency_id = agency.get("id")
        if not isinstance(agency_id, int) or agency_id <= 0:
            agency_id = None

        def provision() -> HmisUserLink:
            return ensure_hmis_user(
                hmis_user_id=hmis_user_id,
                email=email,
                first_name=text(payload.get("first_name")),
                last_name=text(payload.get("last_name")),
                agency_id=agency_id,
                agency_name=text(agency.get("name")) or "Better Angels",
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
        hmis_api_bridge = HmisApiBridge(info=info)

        client_data = hmis_api_bridge.create_client(data)
        current_user = get_current_user(info)

        hmis_client_profile = resolvers.create(
            info,
            HmisClientProfile,
            {
                **client_data,
                "alias": data.alias,
                "created_by": current_user,
            },
        )

        if not hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge.create_client_program(client_hmis_id=hmis_client_profile.hmis_id)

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
        try:
            hmis_client_profile = HmisClientProfile.objects.get(pk=data.hmis_client_profile_id)
        except HmisClientProfile.DoesNotExist:
            raise ObjectDoesNotExist(f"Client Profile matching ID {id} could not be found.")

        if not hmis_client_profile.hmis_id:
            raise ValidationError("Missing Client hmis_id")

        hmis_api_bridge = HmisApiBridge(info=info)

        note_data = hmis_api_bridge.create_note(client_hmis_id=hmis_client_profile.hmis_id, data=data)
        current_user = get_current_user(info)

        client_program = (
            _get_client_program(program_data) if (program_data := note_data.pop("client_program", None)) else None
        )

        hmis_note = resolvers.create(
            info,
            HmisNote,
            {
                **note_data,
                "created_by": current_user,
                "hmis_client_profile": hmis_client_profile,
            },
        )

        hmis_note.client_program = client_program  # type: ignore

        return cast(HmisNoteType, hmis_note)

    @strawberry_django.mutation
    def update_hmis_note(self, info: Info, data: UpdateHmisNoteInput) -> HmisNoteType:
        try:
            hmis_note = HmisNote.objects.get(pk=data.id)
        except HmisNote.DoesNotExist:
            raise ObjectDoesNotExist(f"Note matching ID {id} could not be found.")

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
            user = get_current_user(info)
            permission_group = resolve_permission_group(user, template=CASEWORKER)

            service_request_data = asdict(data)
            service_request_type = str(service_request_data.pop("service_request_type"))
            hmis_note_id = str(service_request_data.pop("hmis_note_id"))
            hmis_note = HmisNote.objects.get(pk=hmis_note_id)

            service_args = get_service_args(service_request_data, permission_group.organization)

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
                    "hmis_client_profile": hmis_note.hmis_client_profile,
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
