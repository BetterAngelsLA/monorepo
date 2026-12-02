"""Provisioning for Clarity ("HMIS") users.

Clarity is the identity provider. A user proves who they are by authenticating
there, and everything in this module happens as a consequence of that proof —
nothing is provisioned ahead of time, so there is no onboarding step between
"Clarity accepted these credentials" and "this person can use the app".

Two records are created on a first login:

* a :class:`~hmis.models.HmisUserLink`, joining the Clarity user id to the
  BetterAngels user, and
* an :class:`~organizations.models.Organization` mirroring the user's Clarity
  agency, with the user as its owner and member — unless another user already
  created it for that agency, in which case the user simply joins it.
"""

import logging
from typing import Optional

from django.db import IntegrityError, transaction
from organizations.models import Organization

from accounts.groups import ORG_ADMIN
from accounts.models import OrganizationProfile, User
from accounts.services import (
    create_organization_with_presets,
    get_or_create_user_by_email,
    member_add,
)
from common.org_types import REGISTRY
from hmis.models import HmisUserLink

logger = logging.getLogger(__name__)

#: Org type given to an organization auto-created for a Clarity agency. Clarity
#: does not classify its agencies, so every auto-created organization is an
#: outreach org; an admin can change it afterwards.
DEFAULT_ORG_TYPE = "outreach"


def _organization_for_agency(agency_id: Optional[int]) -> Optional[Organization]:
    """Return the organization already mirroring *agency_id*, if any."""
    if agency_id is None:
        return None

    profile = OrganizationProfile.objects.select_related("organization").filter(hmis_agency_id=agency_id).first()

    return profile.organization if profile else None


def _create_organization_for_agency(
    *,
    user: User,
    agency_id: int,
    agency_name: str,
) -> Organization:
    org_type = REGISTRY.org_type(DEFAULT_ORG_TYPE)
    if org_type is None:  # pragma: no cover - misconfigured registry
        raise RuntimeError(f"Org type {DEFAULT_ORG_TYPE!r} is not registered")

    organization = create_organization_with_presets(
        name=agency_name,
        preset_names=[DEFAULT_ORG_TYPE],
        owner=user,
        owner_roles=(org_type.member_template, ORG_ADMIN),
    )

    OrganizationProfile.objects.filter(organization=organization).update(hmis_agency_id=agency_id)

    return organization


def _ensure_agency_membership(
    *,
    user: User,
    agency_id: Optional[int],
    agency_name: str,
) -> None:
    """Join *user* to the organization mirroring their Clarity agency.

    Creates the organization when this is the first user seen from that
    agency, with *user* as its owner, so the first person through the door is
    not stranded without an organization.
    """
    if agency_id is None:
        logger.warning("Clarity did not report an agency id; skipping organization provisioning")
        return

    organization = _organization_for_agency(agency_id)

    if organization is None:
        try:
            _create_organization_for_agency(user=user, agency_id=agency_id, agency_name=agency_name)
            return
        except IntegrityError:
            # Another login created it between our lookup and our insert.
            organization = _organization_for_agency(agency_id)
            if organization is None:
                raise

    org_type = REGISTRY.org_type(DEFAULT_ORG_TYPE)
    if org_type is None:  # pragma: no cover - misconfigured registry
        raise RuntimeError(f"Org type {DEFAULT_ORG_TYPE!r} is not registered")

    member_add(
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        middle_name=user.middle_name,
        organization=organization,
        permission_templates=(org_type.member_template,),
    )


@transaction.atomic
def provision_hmis_user(
    *,
    hmis_user_id: int,
    email: str,
    first_name: str,
    last_name: str,
    agency_id: Optional[int],
    agency_name: str,
) -> HmisUserLink:
    """Link a Clarity identity to a BetterAngels user, provisioning both.

    *email* is required: it is the only thing tying a Clarity account to a
    BetterAngels one, so a Clarity identity without one cannot be provisioned.
    """
    user, _ = get_or_create_user_by_email(
        email,
        defaults={"first_name": first_name, "last_name": last_name},
    )

    _ensure_agency_membership(user=user, agency_id=agency_id, agency_name=agency_name)

    return HmisUserLink.objects.create(
        user=user,
        hmis_user_id=hmis_user_id,
        hmis_email=email,
    )
