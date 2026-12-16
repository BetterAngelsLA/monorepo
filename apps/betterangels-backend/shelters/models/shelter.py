"""Core Shelter model and closely related models (Bed, Room, ContactInfo)."""

import datetime
from functools import cache
from typing import Any

import pghistory
import pgtrigger
from django.contrib.gis.db.models import PointField
from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import UniqueConstraint
from django_choices_field import TextChoicesField
from django_ckeditor_5.fields import CKEditor5Field
from model_clone import CloneMixin
from organizations.models import Organization
from phonenumber_field.modelfields import PhoneNumberField
from places.fields import PlacesField

from common.models import BaseModel, OrgScoped
from common.permissions.utils import PermissionSet, perm
from shelters.enums import (
    CITY_COUNCIL_DISTRICT_CHOICES,
    SUPERVISORIAL_DISTRICT_CHOICES,
    BedStatusChoices,
    BedTypeChoices,
    ReservationStatusChoices,
    RoomStatusChoices,
    RoomStyleChoices,
    ScheduleTypeChoices,
    StatusChoices,
)
from shelters.managers import BedManager, RoomManager, ShelterManager
from shelters.open_at import shelters_open_at
from shelters.status import compute_bed_status, compute_room_status, get_last_completed_checkout

from .lookups import (
    SPA,
    Accessibility,
    City,
    Demographic,
    EntryRequirement,
    ExitPolicy,
    Funder,
    MedicalNeed,
    Parking,
    Pet,
    ReferralRequirement,
    RoomStyle,
    ShelterProgram,
    ShelterType,
    SpecialSituationRestriction,
    Storage,
    VaccinationRequirement,
)
from .service import Service

ACTIVE_RESERVATION_STATUSES = (
    ReservationStatusChoices.CHECKED_IN,
    ReservationStatusChoices.CHECK_IN_OVERDUE,
    ReservationStatusChoices.CONFIRMED,
)


@pghistory.track(
    pghistory.InsertEvent("shelter.add"),
    pghistory.UpdateEvent("shelter.update"),
    pghistory.DeleteEvent("shelter.remove"),
    meta={
        "indexes": [
            models.Index(fields=["pgh_obj", "pgh_id"], name="shelter_evt_obj_idx"),
            # Retention filters on ``pgh_created_at``; the aggregate pages on it.
            models.Index(fields=["pgh_created_at"], name="shelter_evt_ca_idx"),
        ],
        "triggers": [pgtrigger.Protect(name="protect_updates", operation=pgtrigger.Update)],
    },
)
class Shelter(OrgScoped, BaseModel):
    class perms(PermissionSet):
        CHANGE_IS_REVIEWED = perm("change_shelter_is_reviewed", "Can change shelter is reviewed")
        VIEW_PRIVATE = perm("view_private_shelter", "Can view private shelters")
        VIEW_BA_REVIEW = perm("view_shelter_ba_review", "Can view shelter BA review")
        CHANGE_BA_REVIEW = perm("change_shelter_ba_review", "Can change shelter BA review")

    objects: ShelterManager = ShelterManager()

    # Basic Information
    name = models.CharField(max_length=255)
    organization = models.ForeignKey(Organization, on_delete=models.SET_NULL, blank=True, null=True)
    location = PlacesField(blank=True, null=True)
    geolocation = PointField(srid=4326, geography=True, blank=True, null=True)
    email = models.EmailField(max_length=254, blank=True, null=True)
    phone = PhoneNumberField(blank=True, null=True)
    website = models.URLField(blank=True, null=True)
    instagram = models.CharField(max_length=255, blank=True, null=True)

    # Hero Image (explicit pick from this shelter's gallery photos)
    hero_image = models.ForeignKey(
        "ShelterPhoto",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    # Summary Information
    description = CKEditor5Field(blank=True, default="")
    demographics = models.ManyToManyField(Demographic)
    demographics_other = models.CharField(max_length=255, blank=True, null=True)
    special_situation_restrictions = models.ManyToManyField(SpecialSituationRestriction)
    shelter_types = models.ManyToManyField(ShelterType)
    shelter_types_other = models.CharField(max_length=255, blank=True, null=True)

    # Sleeping Details
    total_beds = models.PositiveIntegerField(blank=True, null=True)
    room_styles = models.ManyToManyField(RoomStyle)
    room_styles_other = models.CharField(max_length=255, blank=True, null=True)
    add_notes_sleeping_details = CKEditor5Field(verbose_name="Additional Notes", null=True, blank=True)

    # Shelter Details
    accessibility = models.ManyToManyField(Accessibility)
    storage = models.ManyToManyField(Storage)
    pets = models.ManyToManyField(Pet)
    parking = models.ManyToManyField(Parking)
    add_notes_shelter_details = CKEditor5Field(verbose_name="Additional Notes", null=True, blank=True)

    # Policies
    max_stay = models.PositiveIntegerField(blank=True, null=True, verbose_name="Max Stay (days)")
    curfew = models.TimeField(null=True, blank=True)
    on_site_security = models.BooleanField(null=True, blank=True)
    visitors_allowed = models.BooleanField(null=True, blank=True)
    exit_policy = models.ManyToManyField(ExitPolicy)
    exit_policy_other = models.CharField(max_length=255, blank=True, null=True)
    emergency_surge = models.BooleanField(verbose_name="Emergency Capacity Surge Options", null=True, blank=True)
    other_rules = CKEditor5Field(null=True, blank=True)

    # Services Offered
    services = models.ManyToManyField(Service, blank=True)
    other_services = CKEditor5Field(verbose_name="Additional Notes", null=True, blank=True)

    # Entry Requirements
    entry_info = CKEditor5Field(null=True, blank=True)
    entry_requirements = models.ManyToManyField(EntryRequirement)
    referral_requirement = models.ManyToManyField(ReferralRequirement)
    vaccination_requirement = models.ManyToManyField(VaccinationRequirement)
    bed_fees = models.CharField(max_length=255, blank=True, null=True)
    program_fees = models.CharField(max_length=255, blank=True, null=True)

    # Ecosystem Information
    city = models.ForeignKey(
        City,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="shelters",
    )
    cities_served = models.ManyToManyField(City, related_name="serving_shelters")

    spa = models.ForeignKey(
        SPA,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="shelters",
    )
    spas_served = models.ManyToManyField(SPA, related_name="serving_shelters")
    city_council_district = models.PositiveSmallIntegerField(
        choices=CITY_COUNCIL_DISTRICT_CHOICES,
        null=True,
        blank=True,
        verbose_name="LA City Council District",
        db_index=True,
    )
    supervisorial_district = models.PositiveSmallIntegerField(
        choices=SUPERVISORIAL_DISTRICT_CHOICES,
        null=True,
        blank=True,
        verbose_name="Supervisorial District",
        db_index=True,
    )
    shelter_programs = models.ManyToManyField(ShelterProgram)
    shelter_programs_other = models.CharField(max_length=255, blank=True, null=True)
    funders = models.ManyToManyField(Funder)
    funders_other = models.CharField(max_length=255, blank=True, null=True)

    # Better Angels Review
    overall_rating = models.PositiveSmallIntegerField(choices=[(i, str(i)) for i in range(1, 6)], null=True, blank=True)
    subjective_review = CKEditor5Field(null=True, blank=True)
    declined_ba_visit = models.BooleanField(default=False, verbose_name="Declined BA Visit")

    # Better Angels Admin
    status = TextChoicesField(choices_enum=StatusChoices, default=StatusChoices.DRAFT)
    is_private = models.BooleanField(
        default=False,
        verbose_name="Private Shelter",
        help_text="Private shelters are only visible to verified case workers with the appropriate permission.",
    )

    class Meta:
        indexes = [
            models.Index(fields=["status", "is_private"]),
            models.Index(fields=["updated_at"], name="shelter_updated_at_idx"),
        ]

    def __str__(self) -> str:
        return self.name

    def is_open_at(
        self,
        dt: datetime.datetime,
        schedule_type: ScheduleTypeChoices | None = None,
    ) -> bool:
        """Return whether this shelter is open at *dt* per its schedule."""
        if schedule_type is None:
            schedule_type = ScheduleTypeChoices.OPERATING
        return shelters_open_at(
            type(self).objects.filter(pk=self.pk),
            dt=dt,
            schedule_types=[schedule_type],
        ).exists()

    def save(self, *args: Any, **kwargs: Any) -> None:
        latitude = self.location.latitude if self.location else None
        longitude = self.location.longitude if self.location else None

        if latitude is not None and longitude is not None:
            self.geolocation = Point(float(longitude), float(latitude))
        else:
            self.geolocation = None

        super().save(*args, **kwargs)


@pghistory.track(
    pghistory.InsertEvent("bed.add"),
    pghistory.DeleteEvent("bed.remove"),
    pghistory.UpdateEvent("bed.update"),
    meta={
        "indexes": [
            models.Index(fields=["pgh_obj", "pgh_id"], name="bed_evt_obj_idx"),
            # Reached through the shelter (``references(shelter)``).
            models.Index(fields=["shelter", "pgh_id"], name="bed_evt_shelter_idx"),
            # Reached through the room (``references(room)``).
            models.Index(fields=["room", "pgh_id"], name="bed_evt_room_idx"),
            models.Index(fields=["pgh_created_at"], name="bed_evt_ca_idx"),
        ],
        "triggers": [pgtrigger.Protect(name="protect_updates", operation=pgtrigger.Update)],
    },
)
class Bed(CloneMixin, OrgScoped, BaseModel):
    org_via = ("shelter",)

    objects = BedManager()

    _clone_linked_m2m_fields = [
        "accessibility",
        "demographics",
        "funders",
        "medical_needs",
        "pets",
    ]
    _clone_excluded_fields = [
        # Excluded so cloned beds always start AVAILABLE (maintenance_flag=False).
        "last_cleaned",
        "last_cleaned_inspected",
        "maintenance_flag",
        "status_notes",
    ]

    accessibility = models.ManyToManyField(Accessibility, blank=True)
    b7 = models.BooleanField(default=False, blank=True)
    demographics = models.ManyToManyField(Demographic, blank=True)
    fees = models.PositiveIntegerField(blank=True, null=True)
    funders = models.ManyToManyField(Funder, blank=True)
    last_cleaned_inspected = models.DateTimeField(blank=True, null=True)
    last_cleaned = models.DateTimeField(blank=True, null=True)
    maintenance_flag = models.BooleanField(default=False, blank=True)
    medical_needs = models.ManyToManyField(MedicalNeed, blank=True)
    name = models.CharField(max_length=255, blank=True, null=True)
    pets = models.ManyToManyField(Pet, blank=True)
    room = models.ForeignKey("Room", on_delete=models.SET_NULL, blank=True, null=True, related_name="beds")
    shelter = models.ForeignKey(Shelter, on_delete=models.CASCADE, related_name="beds")
    status_notes = models.TextField(blank=True, null=True)
    storage = models.BooleanField(default=False, blank=True)
    type = TextChoicesField(choices_enum=BedTypeChoices, blank=True, null=True)

    class Meta:
        indexes = [
            models.Index(fields=["shelter"]),
        ]

    def clean(self) -> None:
        super().clean()

        # A bed's room must live in the bed's own shelter — otherwise the bed's
        # effective org (``shelter``) and its room's org would drift apart and a
        # cross-org reparent via ``room_id`` could park an org-A bed in an org-B
        # room with no authority at B (ADR 0001 §2.6).  An unknown room id is
        # left for the FK to reject.
        if self.room_id and self.shelter_id:
            room = Room.objects.filter(pk=self.room_id).only("shelter_id").first()
            if room is not None and room.shelter_id != self.shelter_id:
                raise ValidationError({"room": "The selected room does not belong to this shelter."})

    @property
    def computed_status(self) -> BedStatusChoices:
        """Return computed status.

        List/detail querysets should use ``Bed.objects.with_computed_status()`` so
        ``_computed_status`` is set via SQL annotation. Otherwise falls back to
        pure-Python rules in ``status.py`` (single-object paths like tests).
        """
        annotated = getattr(self, "_computed_status", None)
        if annotated is not None:
            return BedStatusChoices(annotated)

        active = self.reservations.filter(status__in=ACTIVE_RESERVATION_STATUSES)
        return compute_bed_status(
            maintenance_flag=self.maintenance_flag,
            last_cleaned=self.last_cleaned,
            last_checkout=get_last_completed_checkout(self.reservations.all()),
            active_reservation_statuses={r.status for r in active},
        )


@pghistory.track(
    pghistory.InsertEvent("room.add"),
    pghistory.UpdateEvent("room.update"),
    pghistory.DeleteEvent("room.remove"),
    meta={
        "indexes": [
            models.Index(fields=["pgh_obj", "pgh_id"], name="room_evt_obj_idx"),
            # Reached through the shelter (``references(shelter)``).
            models.Index(fields=["shelter", "pgh_id"], name="room_evt_shelter_idx"),
            models.Index(fields=["pgh_created_at"], name="room_evt_ca_idx"),
        ],
        "triggers": [pgtrigger.Protect(name="protect_updates", operation=pgtrigger.Update)],
    },
)
class Room(CloneMixin, OrgScoped, BaseModel):
    org_via = ("shelter",)

    objects = RoomManager()

    _clone_linked_m2m_fields = [
        "accessibility",
        "demographics",
        "funders",
        "pets",
    ]
    _clone_excluded_fields = [
        # Excluded so cloned rooms start fresh (AVAILABLE, no operational state).
        "last_cleaned",
        "last_cleaned_inspected",
        "maintenance_flag",
        "notes",
        "status_notes",
    ]
    accessibility = models.ManyToManyField(Accessibility, blank=True)
    amenities = models.TextField(blank=True, null=True)
    demographics = models.ManyToManyField(Demographic, blank=True)
    funders = models.ManyToManyField(Funder, blank=True)
    last_cleaned = models.DateTimeField(blank=True, null=True)
    last_cleaned_inspected = models.DateTimeField(blank=True, null=True)
    maintenance_flag = models.BooleanField(default=False, blank=True)
    medical_respite = models.BooleanField(default=False, blank=True)
    name = models.CharField(max_length=255)
    notes = models.TextField(blank=True, null=True)
    pets = models.ManyToManyField(Pet, blank=True)
    shelter = models.ForeignKey(Shelter, on_delete=models.CASCADE, related_name="rooms")
    storage = models.BooleanField(default=False, blank=True)
    type = TextChoicesField(choices_enum=RoomStyleChoices, blank=True, null=True)
    type_other = models.CharField(max_length=255, blank=True, null=True)

    class Meta:
        constraints = [
            UniqueConstraint(
                fields=["shelter", "name"],
                name="unique_room_per_shelter",
            )
        ]

    def __str__(self) -> str:
        return f"{self.shelter.name} - {self.name}"

    @property
    def computed_status(self) -> RoomStatusChoices:
        """Return computed status.

        List/detail querysets should use ``Room.objects.with_computed_status()`` so
        ``_computed_status`` is set via SQL annotation. Otherwise falls back to
        pure-Python rules in ``status.py`` (single-object paths like tests).
        """
        annotated = getattr(self, "_computed_status", None)
        if annotated is not None:
            return RoomStatusChoices(annotated)

        active = self.reservations.filter(status__in=ACTIVE_RESERVATION_STATUSES)
        return compute_room_status(
            maintenance_flag=self.maintenance_flag,
            last_cleaned=self.last_cleaned,
            last_checkout=get_last_completed_checkout(self.reservations.all()),
            active_reservation_statuses={r.status for r in active},
        )


@pghistory.track(
    pghistory.InsertEvent("shelter.contact_info.add"),
    pghistory.UpdateEvent("shelter.contact_info.update"),
    pghistory.DeleteEvent("shelter.contact_info.remove"),
    meta={
        "indexes": [
            models.Index(fields=["pgh_obj", "pgh_id"], name="contactinfo_evt_obj_idx"),
            models.Index(fields=["shelter", "pgh_id"], name="contactinfo_evt_shelter_idx"),
            models.Index(fields=["pgh_created_at"], name="contactinfo_evt_ca_idx"),
        ],
        "triggers": [pgtrigger.Protect(name="protect_updates", operation=pgtrigger.Update)],
    },
)
class ContactInfo(OrgScoped):
    org_via = ("shelter",)

    class perms(PermissionSet):
        pass

    shelter = models.ForeignKey(Shelter, on_delete=models.CASCADE, related_name="additional_contacts")
    contact_name = models.CharField(max_length=255, verbose_name="Contact Name")
    contact_number = PhoneNumberField(verbose_name="Contact Number")
    contact_email = models.EmailField(blank=True, null=True)
    contact_title = models.CharField(max_length=255, blank=True, null=True)
    is_claimant = models.BooleanField(default=False, db_index=True)

    def __str__(self) -> str:
        return f"{self.contact_name} - {self.contact_number}"


def _get_fields_with_other_option() -> list[str]:
    """
    Auto-detect fields that have the 'other' pattern by finding fields ending with '_other'
    that have a corresponding M2M field.

    Returns:
        List of base field names (without '_other' suffix) that have the other pattern
    """
    return [
        field.name[:-6]  # Remove '_other' suffix
        for field in Shelter._meta.get_fields()
        if isinstance(field, models.CharField)
        and field.name.endswith("_other")
        and hasattr(Shelter, field.name[:-6])  # Check if base M2M field exists
    ]


# Fields that have corresponding _other text fields for "Please specify..." pattern
# Auto-detected by finding fields ending with '_other' that have a corresponding M2M field
# Used by both form validation (admin.py) and model validation (clean method)
@cache
def get_fields_with_other_option() -> list[str]:
    """
    Auto-detect and cache fields with the 'other' pattern (M2M + _other CharField).

    Uses @cache decorator for lazy evaluation and automatic caching without manual state.
    """
    return _get_fields_with_other_option()
