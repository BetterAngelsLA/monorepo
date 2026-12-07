"""Provisioning for Clarity ("HMIS") users.

Clarity is the identity provider. A user proves who they are by authenticating
there, and everything in this module happens as a consequence of that proof —
nothing is provisioned ahead of time, so there is no onboarding step between
"Clarity accepted these credentials" and "this person can use the app".

On every login (not just the first) we guarantee two things:

* a :class:`~hmis.models.HmisUserLink` joining the Clarity user id to a
  BetterAngels user, and
* membership of the organization mirroring the user's Clarity agency.

The second is checked on every login on purpose. A user who was linked before
organizations existed, or who was removed from their organization, or who moved
to another agency in Clarity, must end up in the right organization rather than
being let in without one.
"""

import logging
from dataclasses import dataclass
from http.cookies import SimpleCookie
from typing import Any, Optional
from urllib.parse import urlsplit

import requests
from django.db import IntegrityError, transaction
from organizations.models import Organization

from accounts.groups import ORG_ADMIN
from accounts.models import OrganizationProfile, User
from accounts.services import (
    create_organization_with_presets,
    get_or_create_user_by_email,
    member_add,
)
from common.org_types import REGISTRY, OrgTypeConfig
from common.permissions.config import TemplateConfig
from hmis.models import HmisUserLink

logger = logging.getLogger(__name__)

#: Org type given to an organization auto-created for a Clarity agency. It is
#: the HMIS org type, whose member role is HMIS Member — a Clarity user is
#: provisioned into the workflow they actually use, not BetterAngels' notes and
#: clients one.  An admin moves an agency to another org type if it should have
#: the full product.
DEFAULT_ORG_TYPE = "hmis"

# Clarity serves their own app only to a browser-like client; an unfamiliar
# agent gets the login page instead of JSON. The verification request has to
# look like the client that signed in.
HMIS_BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)


class CannotProvisionHmisUser(Exception):
    """Raised when a Clarity identity lacks what provisioning needs.

    Carries no detail on purpose: callers turn it into one generic rejection so
    the endpoint cannot be used to discover which Clarity accounts exist.
    """


def organization_for_agency(agency_id: Optional[int]) -> Optional[Organization]:
    """Return the organization mapped to *agency_id*, if one is mapped.

    The mapping is ``OrganizationProfile.hmis_agency_id``. It is populated by
    hand for organizations that already existed (an admin points the
    organization at its Clarity agency) and automatically for organizations
    this module creates.
    """
    if agency_id is None:
        return None

    profile = OrganizationProfile.objects.select_related("organization").filter(hmis_agency_id=agency_id).first()

    return profile.organization if profile else None


def _org_type() -> OrgTypeConfig:
    org_type = REGISTRY.org_type(DEFAULT_ORG_TYPE)
    if org_type is None:  # pragma: no cover - misconfigured registry
        raise RuntimeError(f"Org type {DEFAULT_ORG_TYPE!r} is not registered")

    return org_type


def _create_organization_for_agency(
    *,
    user: User,
    agency_id: int,
    agency_name: str,
) -> Organization:
    org_type = _org_type()

    organization = create_organization_with_presets(
        name=agency_name,
        preset_names=[DEFAULT_ORG_TYPE],
        owner=user,
        owner_roles=(org_type.member_template, ORG_ADMIN),
    )

    OrganizationProfile.objects.filter(organization=organization).update(hmis_agency_id=agency_id)

    return organization


def _member_template_for(organization: Organization) -> TemplateConfig:
    """The member-level role an organization's own org type defines.

    Read from the organization rather than from :data:`DEFAULT_ORG_TYPE` on
    purpose: an admin who maps an existing organization to a Clarity agency is
    deciding which workflow that agency's users get.  An organization on the
    HMIS org type grants HMIS Member; one deliberately left on outreach grants
    Caseworker.
    """
    profile = getattr(organization, "profile", None)

    for org_type_name in profile.org_types if profile else []:
        config = REGISTRY.org_type(org_type_name)
        if config is not None:
            return config.member_template

    return _org_type().member_template


def ensure_agency_membership(
    *,
    user: User,
    agency_id: Optional[int],
    agency_name: str,
) -> Optional[Organization]:
    """Guarantee *user* belongs to the organization mapped to their agency.

    Falls back to creating the organization when the first user from an agency
    arrives, with that user as its owner, so nobody is left without one.
    Returns the organization, or ``None`` when Clarity reported no agency.
    """
    if agency_id is None:
        logger.warning("Clarity did not report an agency id; skipping organization provisioning")
        return None

    organization = organization_for_agency(agency_id)

    if organization is None:
        try:
            return _create_organization_for_agency(user=user, agency_id=agency_id, agency_name=agency_name)
        except IntegrityError:
            # Another login created the mapping between our lookup and our
            # insert; join theirs.
            organization = organization_for_agency(agency_id)
            if organization is None:
                raise

    if organization.users.filter(pk=user.pk).exists():
        return organization

    email = user.email
    if not email:
        # Organizations are joined by email, and the user was matched to this
        # one by it; without one there is nobody to add.
        raise CannotProvisionHmisUser

    member_add(
        email=email,
        first_name=user.first_name or "",
        last_name=user.last_name or "",
        middle_name=user.middle_name,
        organization=organization,
        permission_templates=(_member_template_for(organization),),
    )

    return organization


def hmis_host_from_url(base_url: str) -> str:
    """The Clarity instance a base URL names, as ``host[:port]``.

    The host is part of a Clarity identity: sandbox and production share a
    numeric user-id space, so an id alone must never authenticate the other
    instance.
    """
    parts = urlsplit(base_url)
    hostname = (parts.hostname or "").strip().lower()

    if not hostname:
        raise ValueError("HMIS_REST_URL must include a host")

    # Do not key on userinfo, default ports, or casing. Adding/removing :443
    # must not orphan every link.
    if parts.port and parts.port not in (80, 443):
        return f"{hostname}:{parts.port}"

    return hostname


@transaction.atomic
def ensure_hmis_user(
    *,
    hmis_host: str,
    hmis_user_id: int,
    email: str,
    first_name: str,
    last_name: str,
    agency_id: Optional[int],
    agency_name: str,
) -> HmisUserLink:
    """Link a Clarity identity to a BetterAngels user, and place them in their organization.

    Idempotent, and safe to call on every login: an existing host-scoped link
    keeps its user (a changed Clarity email must never re-point a link at a
    different account) while the organization membership is re-asserted.

    A first login may not attach to an existing BetterAngels account by email:
    Clarity controls that address, so treating a match as proof of ownership
    would let whoever can set it in Clarity take over the account. A new user
    is created for a new Clarity identity; an existing account has to be linked
    deliberately (an admin flow, not this endpoint).
    """
    link = HmisUserLink.objects.select_related("user").filter(hmis_host=hmis_host, hmis_user_id=hmis_user_id).first()

    if link is None:
        if not email:
            # Nothing identifies this Clarity account as a person we can link.
            raise CannotProvisionHmisUser

        normalized_email = email.strip().lower()

        # Never bind a Clarity identity to an account it merely shares an
        # email with. The email is Clarity's claim, not proof of ownership.
        if User.objects.filter(email=normalized_email).exists():
            raise CannotProvisionHmisUser

        user, created = get_or_create_user_by_email(
            normalized_email,
            defaults={"first_name": first_name, "last_name": last_name},
        )

        if not created:
            # Another first login may have created both the user and the link
            # between our lookup and this call; join that link, but never adopt
            # an account we did not just create.
            raced = (
                HmisUserLink.objects.select_related("user")
                .filter(hmis_host=hmis_host, hmis_user_id=hmis_user_id)
                .first()
            )

            if raced is not None:
                return raced

            raise CannotProvisionHmisUser

        if not user.is_active:
            raise CannotProvisionHmisUser

        ensure_agency_membership(user=user, agency_id=agency_id, agency_name=agency_name)

        return HmisUserLink.objects.create(
            user=user,
            hmis_host=hmis_host,
            hmis_user_id=hmis_user_id,
        )

    if not link.user.is_active:
        # Membership syncing reactivates users it re-adds, so a deactivated
        # account must be rejected before any of it runs.
        raise CannotProvisionHmisUser

    ensure_agency_membership(user=link.user, agency_id=agency_id, agency_name=agency_name)

    return link


@dataclass(frozen=True)
class HmisIdentity:
    """Who a Clarity session belongs to, as Clarity reported it.

    A value object rather than the raw response: the resolver should not be
    re-parsing Clarity's JSON for a string it might be a number, or an agency
    that might be a list.
    """

    hmis_user_id: int
    email: str
    first_name: str
    last_name: str
    agency_id: Optional[int]
    agency_name: str


def _text(value: Any) -> str:
    """A Clarity string field, or empty when it is not a string."""
    return value.strip() if isinstance(value, str) else ""


def fetch_clarity_identity(base_url: str, cookie_header: str) -> Optional[HmisIdentity]:
    """Who this Clarity cookie belongs to, or ``None`` when it is not a session.

    The HMIS password never reaches this server: the client sends only the
    cookie, and we replay it against Clarity so the identity is Clarity's answer
    rather than the client's claim.

    Every rejection — an empty or unparseable header, a non-200, a body that is
    not the object we expect, an id nobody owns — is ``None``. Only a transport
    failure raises, so the caller can tell an outage from a rejected session.
    """
    cookie_dict = {key: morsel.value for key, morsel in SimpleCookie(cookie_header).items()}
    if not cookie_dict:
        return None

    response = requests.get(
        f"{base_url.rstrip('/')}/api1/current-user",
        params={"fields": "id,email,first_name,last_name,agency.id,agency.name"},
        headers={
            "Accept": "application/json, text/plain, */*",
            "User-Agent": HMIS_BROWSER_USER_AGENT,
        },
        cookies=cookie_dict,
        timeout=10,
        # A redirect would replay the manually supplied session cookie to
        # whatever host the redirect names.
        allow_redirects=False,
    )

    if response.status_code != 200:
        logger.info("HMIS rejected the session: status=%s", response.status_code)
        return None

    try:
        payload = response.json()
    except ValueError:
        return None

    if not isinstance(payload, dict):
        return None

    try:
        hmis_user_id = int(payload.get("id") or 0)
    except ValueError, TypeError:
        return None

    # A body without an id is not a session. Treating it as id 0 would mint a
    # link nobody owns and hand it to the next caller.
    if hmis_user_id <= 0:
        return None

    # Clarity returns an object here; anything else is treated as no agency
    # rather than raising on a payload shape we did not expect.
    agency = payload.get("agency")
    if not isinstance(agency, dict):
        agency = {}

    agency_id = agency.get("id") if isinstance(agency.get("id"), int) else None
    if agency_id is not None and agency_id <= 0:
        agency_id = None

    return HmisIdentity(
        hmis_user_id=hmis_user_id,
        email=_text(payload.get("email")),
        first_name=_text(payload.get("first_name")),
        last_name=_text(payload.get("last_name")),
        agency_id=agency_id,
        agency_name=_text(agency.get("name")) or "Better Angels",
    )
