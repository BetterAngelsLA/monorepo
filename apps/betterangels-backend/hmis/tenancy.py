"""Tenancy helpers for Clarity ids.

Clarity owns the clients and decides which of them a session may see, so there
is no client row of ours to check access against. What we do hold is a client's
notes: every linkage row names the client's Clarity id and the organization that
wrote it. That is enough to refuse attaching work to a client another agency has
already claimed, without inventing a client mirror or asking Clarity twice.
"""

from typing import Optional

from organizations.models import Organization

from accounts.models import User
from hmis.models import HmisNoteLocation


def hmis_organization_ids(user: User) -> list[int]:
    """The organizations whose linkage rows this session can reach.

    HMIS users are members of the organization that mirrors their Clarity
    agency, so a caller's own memberships are the tenant boundary: a row can
    only be read or changed by a session that could have written it.
    """
    # The same request often asks twice (list + count); resolving memberships
    # once keeps the second call free and gives every resolver the same scope.
    cached = user.__dict__.get("_hmis_organization_ids")
    if cached is None:
        cached = list(user.organizations_organization.values_list("id", flat=True))
        user.__dict__["_hmis_organization_ids"] = cached

    return cached


def hmis_organization(user: User) -> Organization:
    """The organization to stamp on a new linkage row.

    Prefer the organization that mirrors a Clarity agency: a user can belong to
    several, and `first()` over an unordered relation would stamp the same note
    under a different organization from run to run.
    """
    organization = (
        user.organizations_organization.filter(profile__hmis_agency_id__isnull=False).order_by("id").first()
        or user.organizations_organization.order_by("id").first()
    )
    if organization is None:
        raise ValueError("No organization to attach the link to")

    return organization


def client_is_linked_to_another_organization(
    user: User,
    client_hmis_id: str,
    organization_ids: Optional[list[int]] = None,
) -> bool:
    """Whether every linkage we hold for this client belongs to other agencies.

    A client we hold nothing about is not claimed by anyone: refusing there would
    make every new client unattachable, and Clarity's own session is the
    authority on whether the caller may see it.

    Pass `organization_ids` when the caller already resolved the user's
    organizations, so one request does not query them twice.
    """
    links = HmisNoteLocation.objects.filter(client_hmis_id=client_hmis_id)

    if not links.exists():
        return False

    ids = organization_ids if organization_ids is not None else hmis_organization_ids(user)

    return not links.filter(organization_id__in=ids).exists()
