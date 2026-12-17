"""
Organization services — higher-level operations per the Django Styleguide.

Reference: https://github.com/HackSoftware/Django-Styleguide#services
"""

from __future__ import annotations

import logging
import uuid
from typing import TYPE_CHECKING, Any

from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from organizations.backends import invitation_backend
from organizations.models import Organization, OrganizationOwner, OrganizationUser

from common.org_types import REGISTRY
from common.permissions.config import RoleDef, TemplateConfig

from .emails import base_url_for
from .groups import ORG_ADMIN
from .models import Grant, OrganizationProfile, OrgTypeChoices, Role
from .models import User as UserModel
from .role_manager import OrgRoleManager
from .seed import _resolve_permissions

if TYPE_CHECKING:
    from .models import User

logger = logging.getLogger(__name__)


# ── User provisioning ────────────────────────────────────────────────


def get_or_create_user_by_email(
    email: str,
    *,
    defaults: dict[str, Any] | None = None,
) -> tuple[UserModel, bool]:
    """Find or create a user by normalized email.

    A single unit of work with **no side effects on existing users**: an
    existing-but-deactivated account is returned unchanged.  Callers that are
    authorized to change account state (e.g. org-admin-initiated flows such as
    ``member_add``) call :func:`reactivate_user` explicitly — anonymous flows
    such as login-code self-signup do not.  Callers own transaction
    boundaries: wrap this in ``transaction.atomic()`` when combining it with
    other writes.

    Emails are stored lowercased by ``User.save()``, so the input is
    normalized (stripped + lowercased) before lookup — otherwise mixed-case
    input would miss the existing row and raise a unique-constraint
    violation.

    ``defaults`` (like :meth:`~django.db.models.QuerySet.get_or_create`)
    seeds field values only when a new user is created.  Brand-new users are
    created active with an unusable password and a random username (the
    codebase convention for programmatically created accounts, cf.
    ``UserManager.create_client``).  Any ``username``/``is_active`` supplied
    via ``defaults`` is ignored — the service always enforces these.

    Returns ``(user, created)``.
    """
    email = email.strip().lower()
    user, created = UserModel.objects.get_or_create(
        email=email,
        defaults={
            **(defaults or {}),
            "username": str(uuid.uuid4()),
            "is_active": True,
        },
    )
    if created:
        user.set_unusable_password()
        # All other fields were just written by the INSERT above; only the
        # password changed.
        user.save(update_fields=["password"])
    return user, created


def reactivate_user(user: UserModel) -> None:
    """Reactivate a deactivated account (no-op if already active).

    Call only from authorized flows (e.g. an org admin re-invites a member via
    ``member_add``); never from anonymous requests such as login-code
    self-signup, or a for-cause deactivation would be silently undone.
    """
    if not user.is_active:
        user.is_active = True
        user.save(update_fields=["is_active"])


# ── Member management ────────────────────────────────────────────────


@transaction.atomic
def member_add(
    *,
    email: str,
    first_name: str,
    last_name: str,
    middle_name: str | None,
    organization: Organization,
    permission_templates: tuple[TemplateConfig, ...],
) -> User:
    """Create or retrieve a user, link to an organization, and assign permissions.

    Returns the :class:`~accounts.models.User`.

    When *user* is already a member of *organization*, only
    *permission_templates* the user does **not** already hold are
    assigned.  This allows the same user to be added through different
    portals (e.g. outreach and shelter operator) without raising an error.
    Existing-but-deactivated users are reactivated via
    :func:`reactivate_user`.
    """
    user, _ = get_or_create_user_by_email(
        email,
        defaults={
            "first_name": first_name,
            "last_name": last_name,
            "middle_name": middle_name,
        },
    )
    # Authorized action: re-adding a member reactivates a deactivated account.
    reactivate_user(user)

    is_existing_member = organization.users.filter(pk=user.pk).exists()

    if not is_existing_member:
        try:
            organization.add_user(user)
        except IntegrityError:
            raise ValidationError(f"{first_name} {last_name} is already a member of {organization.name}.")
        OrgRoleManager(organization).add_roles(user, *permission_templates)
        return user

    # Existing member: only assign templates they do not already hold.
    existing_template_names: set[str] = set(
        Grant.objects.filter(
            principal_user=user,
            scope_org=organization,
            role__name__in=[t.name for t in permission_templates],
        ).values_list("role__name", flat=True)
    )

    new_templates = tuple(t for t in permission_templates if t.name not in existing_template_names)

    if new_templates:
        OrgRoleManager(organization).add_roles(user, *new_templates)

    return user


def invitation_role(permission_templates: tuple[TemplateConfig, ...]) -> TemplateConfig:
    """Pick which role's invitation email to send.

    One email goes out however many roles are granted, so prefer a role whose
    invite template is *not* the generic organization invitation — that body says
    nothing role-specific, while e.g. the Shelter Operator one carries the link to
    the shelter app.  Note Caseworker names the generic template explicitly, so
    "has an ``invite_html``" does not distinguish them; it has to be compared
    against the backend's default.  Ties fall to the given order.
    """
    generic_body = invitation_backend().invitation_body_html
    role_specific = [
        template for template in permission_templates if template.invite_html and template.invite_html != generic_body
    ]
    return (role_specific or list(permission_templates))[0]


def member_invite(
    *,
    organization: Organization,
    email: str,
    permission_templates: tuple[TemplateConfig, ...],
    invited_by: UserModel,
) -> UserModel:
    """Add someone to *organization* with the given roles and email them an invitation.

    The invitation is sent on commit, so a rolled-back membership never produces
    an email promising access the person does not have.  Which role's email is
    used is decided by :func:`invitation_role`.

    Returns the invited :class:`~accounts.models.User`.
    """
    permission_template = invitation_role(permission_templates)
    user = member_add(
        email=email,
        first_name="",
        last_name="",
        middle_name=None,
        organization=organization,
        permission_templates=permission_templates,
    )

    def send_invitation() -> None:
        invitation_backend().create_organization_invite(
            organization=organization,
            invited_by_user=invited_by,
            invitee_user=user,
        )
        invitation_backend().send_invitation(
            user=user,
            sender=invited_by,
            organization=organization,
            base_url=base_url_for(permission_template),
            role_template=permission_template,
        )

    transaction.on_commit(send_invitation)

    return user


# ── Organization creation ─────────────────────────────────────────────


@transaction.atomic
def create_organization_with_presets(
    name: str,
    preset_names: list[str],
    owner: UserModel,
    owner_roles: tuple[TemplateConfig, ...] = (),
) -> Organization:
    """Create an organization preloaded with permission groups and an owner.

    ``preset_names`` are org-type names from
    :data:`common.org_types.REGISTRY` (e.g. ``["shelter"]``,
    ``["outreach", "shelter"]``).

    *owner* is linked via ``organization.add_user`` (which auto-creates
    an ``OrganizationOwner``).  If *owner_roles* is provided, those roles
    are assigned to the owner explicitly via
    :class:`~accounts.role_manager.OrgRoleManager`.  The caller decides which
    roles the owner gets — no implicit derivation from org type order.

    Returns the new :class:`~organizations.models.Organization` — always a new
    row, never an existing one matched on *name*.  Organization names are not
    unique, and resolving one by name let any caller of the public
    ``createOrganization`` mutation land on an organization someone else runs.
    Joining an existing organization goes through an invitation.
    """
    org_types: list[str] = []
    for preset_name in preset_names:
        org_config = REGISTRY.org_type(preset_name)
        if org_config is None:
            raise ValidationError(f"Unknown org-type preset: {preset_name}")
        if org_config.name not in org_types:
            org_types.append(org_config.name)

    org = Organization.objects.create(name=name)

    OrganizationProfile.objects.create(
        organization=org,
        org_types=[OrgTypeChoices(org_type) for org_type in org_types],
    )

    # Link the owner (django-organizations auto-creates OrganizationOwner).
    org.add_user(owner)

    if owner_roles:
        OrgRoleManager(org).add_roles(owner, *owner_roles)

    return org


# ── Member removal ───────────────────────────────────────────────────


@transaction.atomic
def organization_remove_member(
    *,
    organization: Organization,
    user_id: int,
    removed_by: UserModel,
) -> int:
    """Remove a user from an organization.

    Clears all org-scoped roles before deleting the membership.
    Returns the removed user's id.

    Raises :class:`~django.core.exceptions.ValidationError` if the user is
    not a member, is the organization owner, or is *removed_by*.
    """
    try:
        org_user = OrganizationUser.objects.get(
            organization=organization,
            user_id=user_id,
        )
    except OrganizationUser.DoesNotExist:
        raise ValidationError("User is not a member of this organization.")

    if OrganizationOwner.objects.filter(
        organization=organization,
        organization_user=org_user,
    ).exists():
        raise ValidationError("You cannot remove the organization owner. Transfer ownership to another member first.")

    if user_id == removed_by.pk:
        raise ValidationError("You cannot remove yourself from the organization.")

    OrgRoleManager(organization).clear_roles(org_user.user)
    org_user.delete()

    return user_id


@transaction.atomic
def organization_transfer_ownership(
    *,
    organization: Organization,
    new_owner_user_id: int,
) -> UserModel:
    """Make *new_owner_user_id* the owner of *organization*.

    ``Organization.add_user`` makes the first member the owner and
    :func:`organization_remove_member` refuses to remove an owner, so without a
    way to move ownership the first person invited to a new organization could
    never be removed from it.  This is that way.

    Ownership is a single row, so the previous owner simply stops being one; they
    keep their membership and their roles.  Delegates the move to
    ``Organization.change_owner`` so django-organizations' ``owner_changed``
    signal still fires.  An organization that never had an owner has no move to
    make and no old owner to report, so it gets the row outright and no signal —
    the shelter importer's ``get_or_create`` left most of them in that state.

    Raises :class:`~django.core.exceptions.ValidationError` if the new owner is
    not a member of *organization*.
    """
    try:
        new_owner = OrganizationUser.objects.select_related("user").get(
            organization=organization,
            user_id=new_owner_user_id,
        )
    except OrganizationUser.DoesNotExist:
        raise ValidationError("Only a member of this organization can own it.")

    if OrganizationOwner.objects.filter(organization=organization).exists():
        organization.change_owner(new_owner)
    else:
        # An organization built without add_user has no owner row to move.
        OrganizationOwner.objects.create(organization=organization, organization_user=new_owner)

    member: UserModel = new_owner.user
    return member


@transaction.atomic
def member_roles_replace(
    *,
    organization: Organization,
    user_id: int,
    permission_templates: tuple[TemplateConfig, ...],
) -> UserModel:
    """Set which of *organization*'s invitable roles a member holds.

    An invitable role not listed is revoked, which makes this a single edit of
    "what this person can do here" rather than an additive grant.

    Every other org-scoped grant is left alone: ``Organization Admin`` and
    ``Organization Superuser``, the ``REGISTRY.unscoped`` templates, and direct
    grants.  None of those are offered by the surfaces that call this, so
    clearing every grant and re-adding the listed ones would revoke them
    invisibly.

    Raises :class:`~django.core.exceptions.ValidationError` if the user is not a
    member of *organization*.
    """
    try:
        org_user = OrganizationUser.objects.select_related("user").get(
            organization=organization,
            user_id=user_id,
        )
    except OrganizationUser.DoesNotExist:
        raise ValidationError("User is not a member of this organization.")

    member: UserModel = org_user.user
    granted = {template.name for template in permission_templates}
    revoked = tuple(
        template
        for name in REGISTRY.invitable_template_names_for(organization)
        if name not in granted and (template := REGISTRY.template(name)) is not None
    )

    role_manager = OrgRoleManager(organization)
    role_manager.add_roles(member, *permission_templates)
    role_manager.remove_roles(member, *revoked)

    return member


# ── Self-signup ───────────────────────────────────────────────────────


@transaction.atomic
def create_organization_service(
    *,
    user: UserModel,
    organization_name: str,
    org_type_name: str,
) -> tuple[UserModel, Organization]:
    """Create an organization and link *user* as the owner.

    *org_type_name* must match a registered :class:`OrgTypeConfig` with
    ``allow_public_signup=True`` (e.g. ``"shelter"``).

    Returns ``(user, organization)``.

    Does **not** send a welcome email — callers (mutations) are
    responsible for triggering email delivery after the transaction
    commits successfully.
    """
    org_config = REGISTRY.org_type(org_type_name)
    if not org_config or not org_config.allow_public_signup:
        raise ValidationError(f"Org type '{org_type_name}' does not support self-signup.")

    organization = create_organization_with_presets(
        name=organization_name,
        preset_names=[org_type_name],
        owner=user,
        owner_roles=(org_config.member_template, ORG_ADMIN),
    )

    return user, organization


# ── Role + Grant provisioning (ADR 0001 §2.2, §4 phase 1) ───────────────


def _raise_on_phantom_role_permissions(role_def: RoleDef, permission_ids: set[int]) -> None:
    """Fail loudly when a RoleDef permission binds to a phantom ContentType.

    :func:`accounts.seed._resolve_permissions` binds a RoleDef permission to a
    real model when one declares it (e.g. ``reports.view_reports`` on
    ``ScheduledReport``) and only falls back to synthesizing a ContentType from
    the codename's last ``_`` token for portal codenames no model declares (e.g.
    ``organizations.add_org_member``).  A codename that ends up on a ContentType
    with no model class (``change_shelter_is_reviewed`` → ``"reviewed"``) is a
    typo'd custom codename: ``permissions.E005`` silently skips those
    (``model_class()`` → ``None``) and no runtime path can exercise them, so
    provisioning must refuse to create them.  Runs inside :func:`sync_roles`'
    transaction, so the phantom rows are rolled back with the error.
    """
    from django.contrib.auth.models import Permission

    phantoms = [
        f"{permission.content_type.app_label}.{permission.codename}"
        for permission in Permission.objects.filter(pk__in=permission_ids).select_related("content_type")
        if permission.content_type.model_class() is None
    ]
    if phantoms:
        raise RuntimeError(
            f"RoleDef {role_def.name!r} permissions {', '.join(phantoms)} resolve to a "
            "ContentType with no model class.  Custom permission codenames must be "
            "declared in the owning model's Meta.permissions (e.g. 'view_reports' on "
            "ScheduledReport) — a codename no model declares is a typo."
        )


def _all_role_defs() -> tuple[RoleDef, ...]:
    """Every code-owned ``RoleDef`` — the one list :func:`sync_roles` provisions.

    Kept here (lazy imports) rather than in any one domain module: the role
    bundles span shelters, accounts and notes.  The backfills below stay
    domain-specific on purpose — each converts its own template slice at its
    own cutover.
    """
    from accounts.groups import ORG_ADMIN_ROLES
    from notes.groups import CASEWORKER_ROLE, DATA_IMPORTER_ROLE, HMIS_MEMBER_ROLE
    from shelters.groups import ROLES

    return (*ROLES, *ORG_ADMIN_ROLES, CASEWORKER_ROLE, HMIS_MEMBER_ROLE, DATA_IMPORTER_ROLE)


def _rename_legacy_group(group: Group) -> str:
    """Rename a staffed legacy ``auth.Group`` out of a ``RoleDef``'s name.

    ``auth.Group.name`` is unique and at most 150 characters, so the candidate
    is ``"<name> (legacy group <pk>)"`` — pk-suffixed, hence stable across
    runs — with a ``-<n>`` counter for the pathological case in which even that
    candidate is taken.  The renamed row keeps its pk, members and permissions;
    only the name moves.  Returns the new name.
    """
    max_length: int = Group._meta.get_field("name").max_length or 150
    suffix = f" (legacy group {group.pk})"
    candidate = f"{group.name[: max(max_length - len(suffix), 0)]}{suffix}"
    n = 1
    while Group.objects.filter(name=candidate).exclude(pk=group.pk).exists():
        marker = f"-{n}"
        candidate = f"{group.name[: max(max_length - len(suffix) - len(marker), 0)]}{suffix}{marker}"
        n += 1
    group.name = candidate
    group.save(update_fields=["name"])
    return candidate


def _adopt_bare_group_as_role(group: Group, role_def: RoleDef) -> Role:
    """Write the MTI ``accounts_role`` child row for an existing bare ``Group``.

    ``Role(group_ptr=group, ...)`` keeps the group's primary key: the pk is set,
    so Django updates the existing ``auth_group`` row (the name is written
    unchanged) and inserts only the child — the group *becomes* the role,
    keeping its pk, name and any references (admin log rows, guardian object
    permissions) instead of being orphaned or duplicated.  ``name`` is passed
    explicitly: it is a concrete ``Group`` field, and the parent update would
    otherwise blank it.
    """
    role = Role(group_ptr=group, name=group.name, is_global=role_def.is_global)
    role.save()
    return role


def _provision_role(role_def: RoleDef) -> tuple[Role, bool]:
    """Return ``(role, created)`` for *role_def*, resolving name collisions.

    ``Role`` is an MTI subclass of ``auth.Group``, so it shares the
    ``auth_group`` name namespace with every bare ``Group``.  A plain
    ``get_or_create`` inserts the parent row first, which means a legacy *bare*
    ``Group`` holding a ``RoleDef``'s name — no ``Role`` child, so it grants no
    org-scoped authority — aborts the whole
    ``sync_roles`` transaction on ``auth_group_name_key`` (2026-09-11 incident:
    a bare ``Caseworker`` group rolled back Role provisioning, every grant
    backfill and the phantom retire, denying reports/teams to legacy holders).

    The row actually holding the name decides the policy:

    * an existing ``Role`` is returned as-is (no behavior change);
    * a **memberless** bare ``Group`` is adopted — see
      :func:`_adopt_bare_group_as_role`;
    * a bare ``Group`` **with members** cannot be adopted: a scoped ``Role`` in
      ``user.groups`` is a ``permissions.E001`` error, so it is renamed (see
      :func:`_rename_legacy_group`) and a fresh ``Role`` created.  The members
      stay on the renamed group, untouched.

    Idempotent: after the first run the name is held by a ``Role``, so later
    runs take the first branch and touch nothing.
    """
    role = Role.objects.filter(name=role_def.name).first()
    if role is not None:
        return role, False

    group = Group.objects.filter(name=role_def.name).first()
    if group is None:
        return Role.objects.create(name=role_def.name), True

    if group.user_set.exists():
        renamed = _rename_legacy_group(group)
        logger.warning(
            "Renamed legacy group %r to %r before provisioning Role %r (a group with "
            "members cannot be adopted as a scoped Role — permissions.E001)",
            role_def.name,
            renamed,
            role_def.name,
        )
        return Role.objects.create(name=role_def.name), True

    adopted = _adopt_bare_group_as_role(group, role_def)
    logger.info("Adopted legacy group %r as Role %s", role_def.name, role_def.name)
    return adopted, True


def sync_roles() -> None:
    """Create or refresh the code-owned ``Role`` rows (ADR 0001 §2.2).

    One row per :class:`~common.permissions.config.RoleDef` — global roles are
    provisioned once, never per organization.  Idempotent: provision each
    ``Role`` (a pre-existing ``auth.Group`` holding the name is resolved by
    :func:`_provision_role` — ``Role`` is an MTI subclass of ``Group``, so the
    unique name is shared with every ``auth.Group`` row), then reconcile
    ``permissions`` and ``is_global`` from the RoleDef.
    """
    with transaction.atomic():
        for role_def in _all_role_defs():
            role, created = _provision_role(role_def)
            wanted = set(_resolve_permissions(role_def.permissions))
            _raise_on_phantom_role_permissions(role_def, wanted)
            perms_changed = {p.pk for p in role.permissions.all()} != wanted
            global_changed = role.is_global != role_def.is_global
            if perms_changed:
                role.permissions.set(wanted)
            if global_changed:
                role.is_global = role_def.is_global
                role.save(update_fields=["is_global"])
            if created or perms_changed or global_changed:
                logger.info("Synced Role %s (%d perms, global=%s)", role.name, len(wanted), role.is_global)


# ── Grant write services (ADR 0001 §2.10) ────────────────────────────────


def grant_create(*, user: UserModel, role: Role, scope_org: Organization) -> Grant:
    """Grant *user* the scoped *role* at *scope_org* (ADR 0001 §2.2).

    ``full_clean`` validates before saving (per the repo styleguide) — the
    model constraints and :meth:`Grant.clean`, which holds the rule that a
    global Role can never sit in a Grant (mirrors ``permissions.E002``).

    Raises:
        ``django.core.exceptions.ValidationError`` when *role* is global (via
        ``Grant.clean`` through ``full_clean``) or when *user* already holds
        *role* at *scope_org* (checked here — Django's unique checks skip the
        NULL scope-object columns, so ``full_clean`` cannot see the duplicate).
        The DB constraint ``unique_user_grant`` remains the backstop for a
        concurrent double-write.
    """
    from accounts.models import Grant

    grant = Grant(principal_user=user, role=role, scope_org=scope_org)
    grant.full_clean()
    if Grant.objects.filter(
        principal_user=user,
        role=role,
        scope_org=scope_org,
        scope_object_type__isnull=True,
        scope_object_id__isnull=True,
    ).exists():
        raise ValidationError(f"{user} already holds {role.name!r} at {scope_org}.")
    grant.save()

    # A same-request re-read of authority for this user must see the new grant.
    from common.permissions.selectors import invalidate_scope_cache

    invalidate_scope_cache(user)
    return grant


def grant_delegate(
    *,
    principal_org: Organization,
    role: Role,
    scope_org: Organization,
    acting_user: UserModel | None = None,
) -> Grant:
    """Org *principal_org* delegates *role* to *scope_org* (ADR 0001 §2.2, §2.4).

    The delegation is inherited by the principal org's people — those who are
    members of *principal_org* AND hold a direct Grant there ("acting at" the
    org).  The org cannot delegate a role to itself (model constraint
    ``grant_org_principal_is_not_scope``) and a global Role can never be
    delegated (:meth:`Grant.clean` via ``full_clean``, mirroring
    ``permissions.E002``).

    Raises:
        ``django.core.exceptions.ValidationError`` when *role* is global (via
        ``Grant.clean`` through ``full_clean``) or when *principal_org* already
        delegates *role* to *scope_org* (checked here — Django's unique checks
        skip the NULL scope-object columns, so ``full_clean`` cannot see the
        duplicate).  The DB constraint ``unique_org_grant`` remains the backstop
        for a concurrent double-write.
    """
    from accounts.models import Grant

    grant = Grant(principal_org=principal_org, role=role, scope_org=scope_org)
    grant.full_clean()
    if Grant.objects.filter(
        principal_org=principal_org,
        role=role,
        scope_org=scope_org,
        scope_object_type__isnull=True,
        scope_object_id__isnull=True,
    ).exists():
        raise ValidationError(f"{principal_org} already delegates {role.name!r} to {scope_org}.")
    grant.save()
    if acting_user is not None:
        from common.permissions.selectors import invalidate_scope_cache

        invalidate_scope_cache(acting_user)
    return grant


def grant_delete(*, grant: Grant, acting_user: UserModel | None = None) -> None:
    """Revoke a scoped grant — the audit trail is pghistory's, not a flag.

    Invalidates the user principal's snapshot, plus *acting_user* when given —
    the caller's per-request cache is on its own instance, which a database
    reload cannot reach.
    """
    principal_user = grant.principal_user
    grant.delete()
    if principal_user is not None:
        from common.permissions.selectors import invalidate_scope_cache

        invalidate_scope_cache(principal_user)
    if acting_user is not None:
        from common.permissions.selectors import invalidate_scope_cache

        invalidate_scope_cache(acting_user)


def role_assign(*, user: UserModel, role: Role) -> None:
    """Grant *user* a *global* Role by adding it to ``user.groups``.

    .. warning::
       **GLOBAL AUTHORITY — read before calling.** This is the global tier
       (ADR 0001 §2.1): once *role* is in ``user.groups``, *user* can exercise
       every permission *role* carries **across every organization**, with no
       org scope and no per-org audit row.  It is the highest-authority write
       in this module — prefer an org-scoped ``Grant`` (via :func:`grant_create`)
       unless the user genuinely needs org-wide access.

       Today the only *intended* writers of the global tier are the Django
       admin's group picker and provisioning (:func:`backfill_global_role_members`).
       This service has **no production caller yet** — add one deliberately
       (e.g. an admin/member-management flow), never "because it is handy".

    Constraints:

    * *role* **must** be a global Role (``is_global=True``).  Scoped roles are
      exercised exclusively through ``Grant`` rows — never group membership
      (checks ``permissions.E001``) — so a scoped *role* raises
      ``ValidationError`` instead of silently becoming global.
    * Granting is additive and idempotent (Django M2M); revoke with
      :func:`role_remove`.  Membership is visible in the Django admin and in
      ``user.groups``.

    Raises:
        ``django.core.exceptions.ValidationError`` when *role* is scoped.
    """
    if not role.is_global:
        raise ValidationError(f"Role {role.name!r} is scoped; grant it via grant_create, not user.groups.")
    user.groups.add(role)

    # A same-request re-read of authority for this user must see the new role —
    # ``_authority_cache`` / ``_can_anywhere_cache`` memoize the grant snapshot per user.
    from common.permissions.selectors import invalidate_scope_cache

    invalidate_scope_cache(user)


def role_remove(*, user: UserModel, role: Role) -> None:
    """Revoke a *global* Role from *user* — the mirror of :func:`role_assign`.

    Removes *role* from ``user.groups``, withdrawing its global-tier authority.
    Scoped roles are never in ``user.groups`` (they are granted via ``Grant``),
    so removing one here is a no-op rather than an error.
    """
    user.groups.remove(role)

    # A same-request re-read must stop seeing the revoked role — ``_authority_cache`` /
    # ``_can_anywhere_cache`` memoize the grant snapshot per user.
    from common.permissions.selectors import invalidate_scope_cache

    invalidate_scope_cache(user)
