"""Read-only queries for organization permissions — per the Django Styleguide.

Reference: https://github.com/HackSoftware/Django-Styleguide#selectors
"""

import logging
from typing import Optional, Union

from django.contrib.auth.models import AbstractBaseUser, AnonymousUser
from django.db.models import Exists, OuterRef, QuerySet
from organizations.models import Organization, OrganizationUser

from .models import Grant, User

logger = logging.getLogger(__name__)


# ── Single-entity lookups ─────────────────────────────────────────────


def organization_get_for_member(
    *,
    user: Union[AbstractBaseUser, AnonymousUser],
    organization_id: str | int | None,
) -> Optional[Organization]:
    """Return the organization *organization_id* names, if *user* belongs to it."""
    try:
        return Organization.objects.filter(pk=str(organization_id), users=user).first()
    except ValueError, TypeError:
        return None


# ── Role reporting ────────────────────────────────────────────────────


def member_role_names(*, user_id: int, organization_id: int) -> list[str]:
    """Names of the roles *user_id* holds in *organization_id*, sorted."""
    return sorted(
        Grant.objects.filter(principal_user_id=user_id, scope_org_id=organization_id).values_list(
            "role__name", flat=True
        )
    )


def role_names_by_organization(*, user_id: int) -> dict[str, list[str]]:
    """Roles *user_id* holds, grouped by organization name and sorted within each."""
    by_organization: dict[str, set[str]] = {}
    for organization_name, role_name in (
        Grant.objects.filter(principal_user_id=user_id)
        .select_related("scope_org")
        .values_list("scope_org__name", "role__name")
    ):
        by_organization.setdefault(organization_name, set()).add(role_name)
    return {name: sorted(roles) for name, roles in sorted(by_organization.items())}


# ── Per-org permission reporting (ADR 0001 §2.4, finding F24) ──────────


def organization_permissions(user: User, *, org_ids: Optional[set[int]] = None) -> dict[int, list[str]]:
    """Per-org permission lists, ``scopes()``-equivalent (ADR 0001 §2.4).

    For each organization *user* can act in, the permission strings they can
    actually exercise — computed from the same sets the enforcement predicate
    uses, so the report never over-claims what ``scopes``/``can`` would deny:

        perms(O) = perms(user's direct grants at O)
                 ∪ ⋃_{B→O delegation} perms(role_d) ∩ perms(user's grants at B)

    The delegated arm intersects the delegated role's permissions with what
    the user actually holds at the acting org B — the permission-matched rule
    (audit C-1) — mirroring ``scopes``.

    ORG-SCOPED ONLY by design: per-permission "acts anywhere" authority
    (superuser, global Role, ``user_permissions``) is NOT included here — the
    FE surface is :func:`organization_effective_permissions`, which folds the
    global tier in per org.  Keep this function scoped-only: it is the base
    primitive under that wrapper and for any future scoped-only consumer.

    Orgs with no permissions are omitted from the result — consumers treat a
    missing org id as ``[]`` — so a global holder with no org-scoped authority
    collapses the report to ``{}`` instead of one empty entry per org in the
    platform.

    *org_ids* defaults to the FINITE switchable set (:func:`common.permissions.
    selectors.switchable_orgs`) — never an all-orgs expansion: a scoped-only
    report over every org in the platform would produce the same finite entries
    while iterating orgs the user has no scoped authority in.

    Batched: four queries regardless of the org count once *org_ids* is known
    (one more to materialize the default set).  Run once per request.
    """
    from collections import defaultdict

    from common.permissions.selectors import switchable_orgs

    from .models import Grant

    if org_ids is None:
        org_ids = set(switchable_orgs(user).values_list("pk", flat=True))

    # Direct grants at each org — one joined query (scope_org, app, codename).
    held_in_org: dict[int, set[str]] = defaultdict(set)
    for org_id, app, codename in Grant.objects.filter(principal_user=user).values_list(
        "scope_org",
        "role__permissions__content_type__app_label",
        "role__permissions__codename",
    ):
        if org_id is not None:
            held_in_org[org_id].add(f"{app}.{codename}")

    member_org_ids = set(Organization.objects.filter(users=user).values_list("pk", flat=True))

    # Delegated perms, permission-matched: a delegation B→O contributes a permission
    # only when *user* is a member of B AND holds that permission at B (the
    # audit C-1 rule).  One joined query over delegations into requested orgs.
    inherited_in_org: dict[int, set[str]] = defaultdict(set)
    for principal_org_id, org_id, app, codename in Grant.objects.filter(
        scope_org_id__in=org_ids, principal_org__isnull=False
    ).values_list(
        "principal_org_id",
        "scope_org_id",
        "role__permissions__content_type__app_label",
        "role__permissions__codename",
    ):
        perm = f"{app}.{codename}"
        if principal_org_id in member_org_ids and perm in held_in_org.get(principal_org_id, set()):
            inherited_in_org[org_id].add(perm)

    # Only orgs with at least one permission are materialized (see the docstring
    # note above): the GraphQL resolver defaults an absent org to ``[]``.
    report: dict[int, list[str]] = {}
    for org_id in org_ids:
        perms = held_in_org.get(org_id, set()) | inherited_in_org.get(org_id, set())
        if perms:
            report[org_id] = sorted(perms)
    return report


def active_members_in_caller_organizations(queryset: QuerySet[User], *, user: User) -> QuerySet[User]:
    """Active members of the organizations *user* belongs to.

    Used by member-picker queries that have no request-scoped active org: the
    membership test is an EXISTS, so a user in several shared orgs is returned
    once without DISTINCT over the whole user row, and the ordering is stable
    for offset pagination.  The write path still enforces authority at the
    target row's organization.
    """
    return queryset.filter(
        Exists(
            OrganizationUser.objects.filter(
                user=OuterRef("pk"),
                organization_id__in=user.organizations_organization.values("pk"),
            )
        ),
        is_active=True,
    ).order_by("first_name", "last_name", "id")


def organization_effective_permissions(user: User) -> dict[int, list[str]]:
    """EFFECTIVE per-org permission lists (ADR 0001 §5.2 refinement, §7 item 7).

    ``foldable global_permissions(user) ∪ organization_permissions(user)`` per
    org — the merge happens at the REPORT level: one global lookup + the
    batched per-org report, combined once and memoized on the user instance
    (house pattern: ``scopes``).

    The global tier is enforceable at any org (``can()``/``scopes()`` return
    ALL), so every global permission folds into an org entry.

    Bounded to the FINITE switchable set (:func:`common.permissions.selectors.
    switchable_orgs`) — the orgs the FE renders — never an all-orgs expansion.
    Result includes every switchable org (an org with no scoped authority still
    renders the foldable global tier, possibly ``[]``), so consumers can index
    directly.
    """
    from common.permissions.selectors import global_permissions, switchable_orgs

    cached: Optional[dict[int, list[str]]] = user.__dict__.get("_org_effective_permissions")
    if cached is not None:
        return cached

    org_ids = set(switchable_orgs(user).values_list("pk", flat=True))
    scoped = organization_permissions(user, org_ids=org_ids)
    global_perms = set(global_permissions(user))
    result = {org_id: sorted(global_perms | set(scoped.get(org_id, []))) for org_id in org_ids}
    user.__dict__["_org_effective_permissions"] = result
    return result
