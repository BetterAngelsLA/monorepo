"""Seed data for notes (OrganizationService + Categories).

Replaces RunPython data migrations. Called by:

* ``post_migrate`` signal (production & local dev)
* ``conftest.py`` session fixture (CI / ``--no-migrations``)
* ``manage.py seed_data`` management command (manual)

Uses ``get_or_create`` throughout — idempotent, safe to re-run.
"""

from logging import getLogger

from django.db import transaction
from organizations.models import Organization

from notes.enums import ServiceEnum
from notes.models import OrganizationService, OrganizationServiceCategory

logger = getLogger(__name__)

DEFAULT_ORG_NAME = "Better Angels"

SERVICE_CATEGORIES = [
    (
        "Immediate Needs",
        [
            "Food",
            "Water",
            "Bag(s)",
            "Batteries",
            "Blanket",
            "Book",
            "Clothes",
            "Feminine Hygiene",
            "First Aid",
            "Hygiene Kit",
            "Pet Food",
            "Shoes",
            "Shower",
            "Sleeping Bag",
            "Tarp",
            "Tent",
        ],
    ),
    (
        "Communication",
        [
            "Mail Pick Up",
            "California Lifeline Phone",
            "Internet Access",
            "LAHOP",
            "HMIS Consent",
            "Consent to Connect (CM or Council District)",
        ],
    ),
    (
        "Identity",
        [
            "Birth Certificate",
            "DMV No Fee ID Form",
            "Social Security Card Replacement",
        ],
    ),
    (
        "Income",
        [
            "Stimulus Assistance",
            "EBT",
            "SSI/SSDI",
            "Public Benefits Programs",
            "Medi-Cal",
            "Unemployment Certification",
        ],
    ),
    (
        "Housing",
        [
            "Shelter",
            "Storage - Documents",
            "Storage - Belongings",
            "Safe Parking",
        ],
    ),
    (
        "Medical",
        [
            "Dental",
            "Harm Reduction",
            "Medical",
            "Pet Care",
            "Vaccine Passport",
        ],
    ),
    (
        "Mental",
        [
            "DMH Evaluation",
            "Therapist Appointment",
        ],
    ),
    (
        "Social",
        [
            "Family Reunification",
            "Contact Friend",
        ],
    ),
    (
        "Transportation",
        [
            "Metro LIFE Tap",
            "Discount Scooter Rides",
            "Ride",
            "Bicycle",
            "Bicycle Repair",
        ],
    ),
    (
        "Legal",
        [
            "Contact DPSS",
            "Legal Counsel",
            "Notary",
        ],
    ),
]


STANDARD_SERVICE_SPECS = {
    label: (cat_name, svc_idx) for cat_name, labels in SERVICE_CATEGORIES for svc_idx, label in enumerate(labels)
}
STANDARD_SERVICE_LABELS = frozenset(STANDARD_SERVICE_SPECS) | frozenset(service.label for service in ServiceEnum)


def _catalog_is_complete(organization: Organization) -> bool:
    existing = dict(
        OrganizationService.objects.filter(
            organization=organization,
            label__in=STANDARD_SERVICE_LABELS,
        ).values_list("label", "category__name")
    )

    return STANDARD_SERVICE_LABELS <= set(existing) and all(
        existing.get(label) == cat_name for label, (cat_name, _priority) in STANDARD_SERVICE_SPECS.items()
    )


def _seed_catalog(organization: Organization) -> None:
    for cat_idx, (cat_name, service_labels) in enumerate(SERVICE_CATEGORIES):
        category, created = OrganizationServiceCategory.objects.get_or_create(
            name=cat_name,
            organization=organization,
            defaults={"priority": cat_idx},
        )
        if created:
            logger.info(
                "Created OrganizationServiceCategory for organization_id=%s: %s",
                organization.pk,
                cat_name,
            )

        for svc_idx, label in enumerate(service_labels):
            service, created = OrganizationService.objects.get_or_create(
                label=label,
                organization=organization,
                defaults={"category": category, "priority": svc_idx},
            )
            if not created and service.category_id != category.pk:
                # Repair the seed-owned category without resetting the
                # organization's user-editable ordering.
                service.category = category
                service.save(update_fields=["category"])

    for service_enum in ServiceEnum:
        OrganizationService.objects.get_or_create(
            label=service_enum.label,
            organization=organization,
            defaults={"category": None},
        )


def seed_organization_services_for(organization: Organization) -> None:
    """Give *organization* the standard service catalog.

    HMIS agency organizations are created at login time, after the post-migrate
    seed has already run, so they need the same catalog on creation (or on the
    next login for organizations created before this helper existed).
    """
    # Fast path: no row lock on ordinary logins for an already-seeded agency.
    if _catalog_is_complete(organization):
        return

    with transaction.atomic():
        # Re-check under the lock. Concurrent first logins must not both pass
        # the catalog check and race to insert the same rows.
        organization = Organization.objects.select_for_update().get(pk=organization.pk)
        if _catalog_is_complete(organization):
            return

        _seed_catalog(organization)


@transaction.atomic
def seed_organization_services() -> None:
    """Seed the default organization and every already-mapped HMIS agency.

    Runs from ``post_migrate`` and ``seed_data``, so an existing HMIS
    organization is backfilled at deploy time rather than waiting for its next
    login. New agencies are still seeded as they are provisioned.
    """

    org, _ = Organization.objects.get_or_create(name=DEFAULT_ORG_NAME)
    seed_organization_services_for(org)

    hmis_orgs = Organization.objects.filter(profile__hmis_agency_id__isnull=False)
    for hmis_org in hmis_orgs.iterator():
        seed_organization_services_for(hmis_org)
