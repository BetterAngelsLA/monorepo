from typing import Any, cast

import requests
import strawberry
import strawberry_django
from django.contrib.auth import login as django_login
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import IntegrityError, transaction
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


@apply_schema_directives_and_permissions_to_all_fields(
    directives=[HmisDirective],
    permission_classes=[IsHmisAuthenticated],
)
@strawberry.type
class Query:
    """HMIS-scoped queries. All operations require HMIS authentication."""

    @strawberry_django.field
    def hmis_note_locations(self, info: Info, client_hmis_id: str) -> list[HmisNoteLocationType]:
        """Every note of this client that has a location recorded against it.

        Only ours: the notes themselves are Clarity's and are read from Clarity.
        """
        return cast(
            list[HmisNoteLocationType],
            list(
                HmisNoteLocation.objects.filter(client_hmis_id=client_hmis_id)
                .select_related("location")
                .order_by("-created_at")
            ),
        )

    @strawberry_django.field
    def hmis_note_linkages(self, info: Info, client_hmis_id: str, note_hmis_id: str) -> HmisNoteLinkagesType:
        """Everything BetterAngels holds about one Clarity note.

        The note itself is Clarity's and is read from Clarity. This is only the
        attachments we own, so a note that has none needs no row anywhere.
        """
        location_link = (
            HmisNoteLocation.objects.select_related("location")
            .filter(client_hmis_id=client_hmis_id, note_hmis_id=note_hmis_id)
            .first()
        )

        links = list(
            HmisNoteServiceRequest.objects.filter(note_hmis_id=note_hmis_id)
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
                list(Task.objects.filter(hmis_note_hmis_id=note_hmis_id).order_by("created_at")),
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
    def upsert_hmis_note_location(self, info: Info, data: HmisNoteLocationInput) -> LocationType:
        """Record where a note was written, or move it.

        An upsert against the Clarity note id, because there is no note row to
        create first and no reason for a second call to fail: saving the same
        note's location twice should update it.
        """
        with transaction.atomic():
            location_data = cast(dict[str, Any], asdict(data)["location"])
            location = Location.get_or_create_location(location_data)

            HmisNoteLocation.objects.update_or_create(
                note_hmis_id=data.note_hmis_id,
                defaults={
                    "client_hmis_id": data.client_hmis_id,
                    "location": location,
                    "created_by": cast(User, get_current_user(info)),
                },
            )

            return cast(LocationType, location)

    @strawberry_django.mutation
    def delete_hmis_note_location(self, info: Info, data: HmisNoteLinkInput) -> DeletedObjectType:
        link = HmisNoteLocation.objects.filter(
            client_hmis_id=data.client_hmis_id, note_hmis_id=data.note_hmis_id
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
                note_hmis_id=note_hmis_id,
                service_request=service_request,
                service_request_type=ServiceRequestTypeEnum(service_request_type),
            )

            return cast(ServiceRequestType, service_request)

    @strawberry_django.mutation
    def remove_hmis_note_service_request(
        self, info: Info, data: RemoveHmisNoteServiceRequestInput
    ) -> DeletedObjectType:
        link = HmisNoteServiceRequest.objects.filter(
            note_hmis_id=data.note_hmis_id, service_request_id=int(data.service_request_id)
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
        with transaction.atomic():
            HmisNoteLocation.objects.filter(client_hmis_id=data.client_hmis_id, note_hmis_id=data.note_hmis_id).delete()
            HmisNoteServiceRequest.objects.filter(note_hmis_id=data.note_hmis_id).delete()
            Task.objects.filter(hmis_note_hmis_id=data.note_hmis_id).delete()

        return DeletedObjectType(id=int(data.note_hmis_id))
