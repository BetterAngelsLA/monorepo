import os
import uuid

import pghistory
from django.db import models
from django.db.models import Model
from django_choices_field import TextChoicesField

from accounts.models import User
from common.models import BaseModel, Location
from hmis.enums import HmisGenderEnum, HmisRaceEnum
from notes.enums import ServiceRequestTypeEnum
from notes.models import ServiceRequest


# Kept for the historical migrations that reference them by dotted path: the
# table they belonged to is dropped in 0008, but 0001 still names these.
def get_hmis_client_profile_photo_file_path(instance: Model, filename: str) -> str:
    ext = filename.split(".")[-1]
    return os.path.join("hmis_client_profile_photos/", f"{uuid.uuid4()}.{ext}")


def get_default_race_list() -> list[HmisRaceEnum]:
    return [HmisRaceEnum.NOT_COLLECTED]


def get_default_gender_list() -> list[HmisGenderEnum]:
    return [HmisGenderEnum.NOT_COLLECTED]


@pghistory.track(
    pghistory.InsertEvent("hmisnotelocation.add"),
    pghistory.UpdateEvent("hmisnotelocation.update"),
    pghistory.DeleteEvent("hmisnotelocation.remove"),
)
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
    """

    note_hmis_id = models.CharField(max_length=50, unique=True)
    client_hmis_id = models.CharField(max_length=50, db_index=True)
    location = models.ForeignKey(
        Location, on_delete=models.SET_NULL, null=True, blank=True, related_name="hmis_note_locations"
    )
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="hmis_note_locations"
    )

    objects = models.Manager()


@pghistory.track(
    pghistory.InsertEvent("hmisnoteservicerequest.add"),
    pghistory.UpdateEvent("hmisnoteservicerequest.update"),
    pghistory.DeleteEvent("hmisnoteservicerequest.remove"),
)
class HmisNoteServiceRequest(BaseModel):
    """A service recorded against a Clarity note.

    An explicit through table rather than two many-to-many fields on a note row,
    because there is no note row: the note is named by its Clarity id.

    It carries ``service_request_type`` because a ``ServiceRequest`` does not:
    that table has no notion of provided-versus-requested, which is a fact about
    the note's use of the service, not about the request.
    """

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
    hmis_user_id = models.PositiveIntegerField(unique=True)
    verified_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"{self.user_id} -> {self.hmis_user_id}"
