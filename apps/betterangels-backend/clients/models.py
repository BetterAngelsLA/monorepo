import os
import uuid
from typing import Any, ClassVar, List, Optional, cast

import pghistory
from dateutil.relativedelta import relativedelta
from django.contrib.contenttypes.fields import GenericRelation
from django.contrib.gis.db.models import PointField
from django.contrib.postgres.fields import ArrayField
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Model, QuerySet
from django.db.models.functions import Lower
from django.utils import timezone
from django.utils.encoding import force_str
from django_choices_field import TextChoicesField
from phonenumber_field.modelfields import PhoneNumberField
from strawberry_django.descriptors import model_property

from betterangels_backend import settings
from clients.enums import (
    AdaAccommodationEnum,
    ClientDocumentNamespaceEnum,
    EyeColorEnum,
    GenderEnum,
    HairColorEnum,
    HmisAgencyEnum,
    LanguageEnum,
    LivingSituationEnum,
    MaritalStatusEnum,
    PreferredCommunicationEnum,
    PronounEnum,
    RaceEnum,
    RelationshipTypeEnum,
    SocialMediaEnum,
    VeteranStatusEnum,
)
from common.constants import CALIFORNIA_ID_REGEX
from common.models import Access, AccessClass, Attachment, BaseModel, OrgScoped, PhoneNumber
from common.permissions.utils import PermissionSet

DOC_READY_NAMESPACES = [
    ClientDocumentNamespaceEnum.DRIVERS_LICENSE_FRONT,
    ClientDocumentNamespaceEnum.DRIVERS_LICENSE_BACK,
    ClientDocumentNamespaceEnum.PHOTO_ID,
    ClientDocumentNamespaceEnum.BIRTH_CERTIFICATE,
    ClientDocumentNamespaceEnum.SOCIAL_SECURITY_CARD,
    ClientDocumentNamespaceEnum.OTHER_DOC_READY,
]
CONSENT_FORM_NAMESPACES = [
    ClientDocumentNamespaceEnum.CONSENT_FORM,
    ClientDocumentNamespaceEnum.HMIS_FORM,
    ClientDocumentNamespaceEnum.INCOME_FORM,
    ClientDocumentNamespaceEnum.OTHER_FORM,
]


def get_client_profile_photo_file_path(instance: Model, filename: str) -> str:
    """
    Generates a unique path for storing an uploaded file by appending a UUID to the
    file's original name, preserving its extension. Designed for use in Django's
    FileField or ImageField 'upload_to' parameter, it ensures each file has a unique
    name and organizes files in the 'client_profile_photos/' directory.

    Parameters:
    - instance (models.Model): The model instance the file is attached to. Not used in
      this function, but required for 'upload_to'.
    - filename (str): The original filename, used to keep the file extension.

    Returns:
    - str: The unique file storage path, combining 'client_profile_photos/' and the UUID-named
      file.

    Example:
        Use in a Django model to ensure uploaded files are uniquely named and organized.
        file = models.FileField(upload_to=get_client_profile_photo_file_path)
    """
    ext = filename.split(".")[-1]
    unique_filename = f"{uuid.uuid4()}.{ext}"
    return os.path.join("client_profile_photos/", unique_filename)


_UNKNOWN_PARENT = object()
"""Baseline marker: the row was loaded without its ``client_profile_id`` column."""


class ClientFamilyMember(models.Model):
    """A client-family row cannot be moved to a different client.

    The nested ``updateClientProfile`` path already pins the parent through
    ``args``; this covers the direct mutations (and any other ``save()`` path)
    so a payload cannot reparent a contact, HMIS, household, or social row.
    The merge service moves rows with ``queryset.update()``, which bypasses
    ``save()``, so merges are unaffected.

    A ``.only()``/``.defer()`` load does not carry the FK column, so ``from_db``
    records an unknown baseline and ``save`` reads the stored parent before
    comparing — the guard cannot be skipped by narrowing the queryset.
    """

    class Meta:
        abstract = True

    @classmethod
    def from_db(cls, db: Any, field_names: Any, values: Any, *args: Any, **kwargs: Any) -> "ClientFamilyMember":
        instance = super().from_db(db, field_names, values, *args, **kwargs)
        instance._loaded_client_profile_id = (
            getattr(instance, "client_profile_id", None) if "client_profile_id" in field_names else _UNKNOWN_PARENT
        )
        return instance

    def refresh_from_db(self, *args: Any, **kwargs: Any) -> None:
        super().refresh_from_db(*args, **kwargs)
        self._loaded_client_profile_id = getattr(self, "client_profile_id", None)

    def save(self, *args: Any, **kwargs: Any) -> None:
        original = getattr(self, "_loaded_client_profile_id", None)
        if original is _UNKNOWN_PARENT and self.pk is not None:
            # The FK column was deferred at load time; compare against the stored
            # parent, not the (unset) attribute, so the guard still fires. The
            # column name comes from the field because the abstract base does not
            # declare ``client_profile`` (the concrete subclasses do).
            parent_field = cast(Any, type(self))._meta.get_field("client_profile")
            original = type(self)._base_manager.filter(pk=self.pk).values_list(parent_field.attname, flat=True).first()
        current = getattr(self, "client_profile_id", None)
        if original is not None and current != original:
            raise ValidationError("A client's related record cannot be moved to another client.")
        super().save(*args, **kwargs)
        self._loaded_client_profile_id = current


@pghistory.track(
    pghistory.InsertEvent("hmis_profile.add"),
    pghistory.UpdateEvent("hmis_profile.update"),
    pghistory.DeleteEvent("hmis_profile.remove"),
)
class HmisProfile(ClientFamilyMember, OrgScoped, BaseModel):
    # The client family rides ClientProfile's write class (RFC 0002):
    # platform-shared for reads, SHARED for writes — any holder of the
    # permission may act.
    org_via = None
    access = Access(write=AccessClass.SHARED)

    client_profile = models.ForeignKey("ClientProfile", on_delete=models.CASCADE, related_name="hmis_profiles")
    hmis_id = models.CharField(max_length=50)
    agency = TextChoicesField(choices_enum=HmisAgencyEnum)

    class Meta:
        constraints = [models.UniqueConstraint(Lower("hmis_id"), "agency", name="unique_hmis_id_agency")]


class AbstractClientProfile(BaseModel):
    ada_accommodation = ArrayField(
        base_field=TextChoicesField(choices_enum=AdaAccommodationEnum), blank=True, null=True
    )
    address = models.TextField(blank=True, null=True)
    california_id = models.CharField(
        max_length=8,
        unique=True,
        blank=True,
        null=True,
        validators=[
            RegexValidator(regex=CALIFORNIA_ID_REGEX, message="California ID must be 1 letter followed by 7 numbers")
        ],
    )
    date_of_birth = models.DateField(blank=True, null=True)
    documents = GenericRelation("ClientDocument")
    email = models.EmailField(unique=True, null=True, blank=True)
    eye_color = TextChoicesField(choices_enum=EyeColorEnum, blank=True, null=True)
    first_name = models.CharField(max_length=50, blank=True, null=True, db_index=True)
    hair_color = TextChoicesField(choices_enum=HairColorEnum, blank=True, null=True)
    height_in_inches = models.FloatField(blank=True, null=True)
    important_notes = models.TextField(blank=True, null=True)
    last_name = models.CharField(max_length=50, blank=True, null=True, db_index=True)
    living_situation = TextChoicesField(choices_enum=LivingSituationEnum, blank=True, null=True)
    mailing_address = models.TextField(blank=True, null=True)
    marital_status = TextChoicesField(choices_enum=MaritalStatusEnum, blank=True, null=True)
    phone_number = PhoneNumberField(region="US", blank=True, null=True)
    phone_numbers = GenericRelation(PhoneNumber)
    physical_description = models.TextField(blank=True, null=True)
    place_of_birth = models.CharField(max_length=100, blank=True, null=True)
    preferred_communication = ArrayField(
        base_field=TextChoicesField(choices_enum=PreferredCommunicationEnum), blank=True, null=True
    )
    preferred_language = TextChoicesField(choices_enum=LanguageEnum, blank=True, null=True)
    pronouns = TextChoicesField(choices_enum=PronounEnum, blank=True, null=True)
    pronouns_other = models.CharField(max_length=100, null=True, blank=True)
    residence_address = models.TextField(blank=True, null=True)
    residence_geolocation = PointField(srid=4326, geography=True, blank=True, null=True)
    spoken_languages = ArrayField(base_field=TextChoicesField(choices_enum=LanguageEnum), blank=True, null=True)
    unhoused_start_date = models.DateField(blank=True, null=True)

    class Meta:
        abstract = True


class ClientProfileQuerySet(QuerySet["ClientProfile"]):
    """Custom QuerySet for ClientProfile."""

    def active(self) -> ClientProfileQuerySet:
        """Exclude profiles that have been merged into another."""
        return self.filter(merged_into__isnull=True)


class ClientProfileManager(models.Manager.from_queryset(ClientProfileQuerySet)["ClientProfile"]):  # type: ignore[misc]
    """Default manager: excludes merged profiles automatically.

    Use ``including_merged()`` when you need every profile (e.g. the merge
    service internals and admin merge view).
    """

    def get_queryset(self) -> ClientProfileQuerySet:
        return cast(ClientProfileQuerySet, super().get_queryset().active())

    def including_merged(self) -> ClientProfileQuerySet:
        """Return an unfiltered QuerySet (all profiles, merged or not)."""
        return ClientProfileQuerySet(self.model, using=self._db)


@pghistory.track(
    pghistory.InsertEvent("client_profile.add"),
    pghistory.UpdateEvent("client_profile.update"),
    pghistory.DeleteEvent("client_profile.remove"),
)
class ClientProfile(OrgScoped, AbstractClientProfile):
    org_via = None  # platform-shared by product decision (ADR 0001 §2.3)
    # SHARED write class (RFC 0002 decision #1): client CHANGE/DELETE today come
    # from model-level perms on the CASEWORKER group (global-tier behavior in
    # disguise), so the cutover preserves that as "holds the permission
    # anywhere" — can_obj(user, clients.change_clientprofile, row) == can_anywhere.
    access = Access(write=AccessClass.SHARED)

    objects = ClientProfileManager()  # hides merged profiles by default
    gender = TextChoicesField(choices_enum=GenderEnum, blank=True, null=True)
    gender_other = models.CharField(max_length=100, null=True, blank=True)
    merged_at = models.DateTimeField(null=True, blank=True)
    merged_data = models.JSONField(null=True, blank=True)
    merged_into = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="merged_from",
    )
    middle_name = models.CharField(max_length=50, blank=True, null=True)
    nickname = models.CharField(max_length=50, blank=True, null=True)
    profile_photo = models.ImageField(upload_to=get_client_profile_photo_file_path, blank=True, null=True)
    race = TextChoicesField(choices_enum=RaceEnum, blank=True, null=True)
    veteran_status = TextChoicesField(choices_enum=VeteranStatusEnum, blank=True, null=True)

    @model_property
    def doc_ready_documents(self: "ClientProfile") -> List["ClientDocument"]:
        return self.documents.filter(namespace__in=DOC_READY_NAMESPACES) or []

    @model_property
    def consent_form_documents(self: "ClientProfile") -> List["ClientDocument"]:
        return self.documents.filter(namespace__in=CONSENT_FORM_NAMESPACES) or []

    @model_property
    def other_documents(self: "ClientProfile") -> List["ClientDocument"]:
        return self.documents.filter(namespace=ClientDocumentNamespaceEnum.OTHER_CLIENT_DOCUMENT) or []

    @model_property
    def age(self) -> Optional[int]:
        if not self.date_of_birth:
            return None

        today = timezone.now().date()
        age = relativedelta(today, self.date_of_birth).years

        return age

    @model_property
    def display_pronouns(self) -> Optional[str]:
        if not self.pronouns:
            return None

        if self.pronouns == PronounEnum.OTHER:
            return self.pronouns_other

        return force_str(self.pronouns.label)

    @model_property
    def display_gender(self) -> Optional[str]:
        if not self.gender:
            return None

        if self.gender == GenderEnum.OTHER:
            return self.gender_other

        return force_str(self.gender.label)

    def save(self, *args: Any, **kwargs: Any) -> None:
        if self.california_id:
            self.california_id = self.california_id.upper()
        else:
            self.california_id = None

        if self.email:
            self.email = self.email.lower()
        else:
            self.email = None

        super().save(*args, **kwargs)

    @model_property
    def full_name(self: "ClientProfile") -> str:
        name_parts = filter(None, [self.first_name, self.middle_name, self.last_name])
        return " ".join(name_parts).strip()

    def __str__(self: "ClientProfile") -> str:
        return f"{self.full_name} ({self.pk})" if self.full_name else str(self.pk)

    class Meta:
        ordering = ["first_name"]


class ClientDocumentManager(models.Manager["ClientDocument"]):
    def get_queryset(self) -> QuerySet["ClientDocument"]:
        # The ContentType lookup by label is the existing join; resolving the
        # ContentType id via get_for_model() would add a query after cache clear.
        return super().get_queryset().filter(content_type__app_label="clients", content_type__model="clientprofile")


class ClientDocument(Attachment, OrgScoped):
    """A client document: an Attachment whose write authority is the uploading org.

    It shares the ``Attachment`` table but is its own model on purpose: note and
    shelter attachments are parent-gated, while client documents are
    upload-org-owned.  Declaring the reach here lets the grant predicate enforce
    that difference instead of every caller remembering it.

    Reads stay SHARED (RFC 0002) and are gated with ``ClientDocument.perms.VIEW``
    plus the ``can_anywhere`` checker.  Writes derive ORG from ``upload_org``.
    """

    org_via = ("upload_org",)

    objects: ClassVar[ClientDocumentManager] = ClientDocumentManager()

    class Meta:
        proxy = True
        verbose_name = "Client Document"
        verbose_name_plural = "Client Documents"


@pghistory.track(
    pghistory.InsertEvent("social_media_profile.add"),
    pghistory.UpdateEvent("social_media_profile.update"),
    pghistory.DeleteEvent("social_media_profile.remove"),
)
class SocialMediaProfile(ClientFamilyMember, OrgScoped, BaseModel):
    # Client family — ClientProfile's write class (RFC 0002), see HmisProfile.
    org_via = None
    access = Access(write=AccessClass.SHARED)

    client_profile = models.ForeignKey(ClientProfile, on_delete=models.CASCADE, related_name="social_media_profiles")
    platform = TextChoicesField(choices_enum=SocialMediaEnum)
    platform_user_id = models.CharField(max_length=100)


@pghistory.track(
    pghistory.InsertEvent("client_contact.add"),
    pghistory.UpdateEvent("client_contact.update"),
    pghistory.DeleteEvent("client_contact.remove"),
)
class ClientContact(ClientFamilyMember, OrgScoped, BaseModel):
    # Client family — ClientProfile's write class (RFC 0002), see HmisProfile.
    org_via = None
    access = Access(write=AccessClass.SHARED)

    client_profile = models.ForeignKey(ClientProfile, on_delete=models.CASCADE, related_name="contacts")
    name = models.CharField(max_length=100, null=True, blank=True)
    email = models.EmailField(null=True, blank=True)
    phone_number = PhoneNumberField(region="US", blank=True, null=True)
    mailing_address = models.TextField(null=True, blank=True)
    relationship_to_client = TextChoicesField(RelationshipTypeEnum, null=True, blank=True)
    relationship_to_client_other = models.CharField(max_length=100, null=True, blank=True)


@pghistory.track(
    pghistory.InsertEvent("client_household_member.add"),
    pghistory.UpdateEvent("client_household_member.update"),
    pghistory.DeleteEvent("client_household_member.remove"),
)
class ClientHouseholdMember(ClientFamilyMember, OrgScoped, BaseModel):
    # Client family — ClientProfile's write class (RFC 0002), see HmisProfile.
    org_via = None
    access = Access(write=AccessClass.SHARED)

    client_profile = models.ForeignKey(ClientProfile, on_delete=models.CASCADE, related_name="household_members")
    name = models.CharField(max_length=100, null=True, blank=True)
    date_of_birth = models.DateField(blank=True, null=True)
    gender = TextChoicesField(choices_enum=GenderEnum, blank=True, null=True)
    gender_other = models.CharField(max_length=100, null=True, blank=True)
    relationship_to_client = TextChoicesField(RelationshipTypeEnum, null=True, blank=True)
    relationship_to_client_other = models.CharField(max_length=100, null=True, blank=True)

    @model_property
    def display_gender(self) -> Optional[str]:
        if not self.gender:
            return None

        if self.gender == GenderEnum.OTHER:
            return self.gender_other

        return force_str(self.gender.label)


# Data Import #
class ClientProfileDataImport(models.Model):
    """
    Model to track a client profile import job.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    imported_at = models.DateTimeField(auto_now_add=True)
    source_file = models.CharField(max_length=255)
    imported_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    notes = models.TextField(blank=True, default="")

    def __str__(self) -> str:
        return f"ClientProfile Import {self.id} from {self.source_file} at {self.imported_at}"


class ClientProfileImportRecord(models.Model):
    """
    Model to record each imported row (i.e. client profile) for a given
    ClientProfileDataImport job.

    Stores the original CSV row (raw_data), the original CSV id (source_id),
    and, if successfully imported, a link to the ClientProfile created via GraphQL.
    """

    import_job = models.ForeignKey(ClientProfileDataImport, on_delete=models.CASCADE, related_name="records")
    source_id = models.CharField(max_length=255)
    source_name = models.CharField(max_length=255)
    client_profile = models.ForeignKey(
        "clients.ClientProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    raw_data = models.JSONField()
    success = models.BooleanField(default=False)
    error_message = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class perms(PermissionSet):
        pass

    class Meta:
        indexes = [
            models.Index(fields=["import_job", "success", "source_name", "source_id"]),
        ]

    def __str__(self) -> str:
        status = "Success" if self.success else "Failed"
        return f"ClientProfile Import Record {self.source_id} ({status})"
