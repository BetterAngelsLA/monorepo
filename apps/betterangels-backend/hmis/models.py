from django.db import models
from django_choices_field import TextChoicesField
from organizations.models import Organization

from accounts.models import User
from common.models import BaseModel, Location
from notes.enums import ServiceRequestTypeEnum
from notes.models import ServiceRequest


class HmisNoteLocation(BaseModel):
    """Where a Clarity note was recorded, which is the only part we own.

    There is no note row behind this: the note, its title, its body and its
    date are Clarity's. This holds the location and nothing else, keyed by the
    Clarity note id, so writing a note's location is a single upsert against an
    id we already have — not a create of some local stand-in for the note.

    Note ids are Clarity-wide, not per client: a scan of every client in the
    sandbox returned 39 note ids with no collision and one interleaved sequence,
    and a note carries no program requirement. So the note id alone is the key.

    The client id is kept because the map asks "which of this client's notes have
    a location", and only Clarity knows which notes belong to a client.

    ``organization`` is the tenant: the BetterAngels organization that mirrors the
    Clarity agency the caller is signed in to. Clarity note ids are Clarity-wide,
    so without it any HMIS session could read or rewrite another agency's pin.
    """

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="hmis_note_locations")
    note_hmis_id = models.CharField(max_length=50, unique=True)
    client_hmis_id = models.CharField(max_length=50, db_index=True)
    location = models.ForeignKey(
        Location, on_delete=models.SET_NULL, null=True, blank=True, related_name="hmis_note_locations"
    )
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="hmis_note_locations"
    )

    objects = models.Manager()


class HmisNoteServiceRequest(BaseModel):
    """A service recorded against a Clarity note.

    An explicit through table rather than two many-to-many fields on a note row,
    because there is no note row: the note is named by its Clarity id.

    It carries ``service_request_type`` because a ``ServiceRequest`` does not:
    that table has no notion of provided-versus-requested, which is a fact about
    the note's use of the service, not about the request.

    It carries ``organization`` for the same reason the location link does: the
    Clarity note id is not scoped to an agency.
    """

    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="hmis_note_service_requests")
    note_hmis_id = models.CharField(max_length=50, db_index=True)
    service_request = models.ForeignKey(ServiceRequest, on_delete=models.CASCADE, related_name="hmis_note_links")
    service_request_type = TextChoicesField(choices_enum=ServiceRequestTypeEnum)

    objects = models.Manager()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["note_hmis_id", "service_request"],
                name="hmis_note_service_request_unique",
                violation_error_message="A service is recorded against a note once.",
            ),
        ]


class HmisUserLink(models.Model):
    """Links a BetterAngels user to their Clarity (HMIS) user id.

    Integration state, not profile data: the id is the whole link, it is
    created on the user's first Clarity login, and it can be revoked without
    touching the user. Ids are only unique per Clarity instance (sandbox and
    production share a numeric id space).
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="hmis_links")
    #: The Clarity instance this id belongs to (host[:port]). Sandbox and
    #: production share a numeric id space, so the id alone is not an identity.
    hmis_host = models.CharField(max_length=255, db_index=True)
    hmis_user_id = models.PositiveIntegerField()
    verified_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["hmis_host", "hmis_user_id"],
                name="hmis_user_link_host_user_unique",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} -> {self.hmis_host}/{self.hmis_user_id}"
