"""Org-scoped role manager — mechanical add/remove/clear/replace operations.

Every org-scoped role is a scoped ``Role`` linked to the user through a
``Grant``; there is no group-membership arm to mirror anymore.

Placed in its own module to avoid circular imports between
:mod:`accounts.services` and :mod:`accounts.utils`.
"""

from typing import TYPE_CHECKING

from django.db import transaction
from organizations.models import Organization

from .models import Grant, Role, User

if TYPE_CHECKING:
    from common.permissions.config import TemplateConfig


class OrgRoleManager:
    """Manage org-scoped roles for a user.

    Provides mechanical operations — adding, removing, and replacing role
    grants.  Business rules (e.g. "cannot remove the org owner") belong in the
    calling layer, not here.
    """

    def __init__(self, organization: Organization) -> None:
        self.organization: Organization = organization

    # ── Public API ──────────────────────────────────────────────────────

    @transaction.atomic
    def add_roles(self, user: User, *templates: "TemplateConfig") -> None:
        """Add one or more roles to *user* at this organization.

        ``templates`` are :class:`~common.permissions.config.TemplateConfig`
        objects such as :data:`~notes.groups.CASEWORKER`; each resolves to the
        scoped ``Role`` of the same name and a ``Grant`` at this org.
        """
        for template_config in templates:
            self._mirror_grant(user, template_config.name)

    @transaction.atomic
    def remove_roles(self, user: User, *templates: "TemplateConfig") -> None:
        """Remove specific roles from *user* at this organization."""
        for template_config in templates:
            self._unmirror_grant(user, template_config.name)

    @transaction.atomic
    def clear_roles(self, user: User) -> None:
        """Remove all org-scoped roles from *user* at this organization."""
        Grant.objects.filter(principal_user=user, scope_org=self.organization).delete()

    @transaction.atomic
    def replace_roles(self, user: User, *templates: "TemplateConfig") -> None:
        """Replace all org-scoped roles.  Convenience: clear + add."""
        self.clear_roles(user)
        self.add_roles(user, *templates)

    # ── Grant helpers ───────────────────────────────────────────────────

    def _role_for(self, template_name: str) -> Role | None:
        """The scoped ``Role`` row backing *template_name*, if provisioned."""
        return Role.objects.filter(name=template_name, is_global=False).first()

    def _mirror_grant(self, user: User, template_name: str) -> None:
        """Create the scoped ``Role`` grant for *template_name*.

        A missing Role on this grant path is a deployment/provisioning error,
        not a reason to report success without granting anything.
        """
        role = self._role_for(template_name)
        if role is None:
            raise Role.DoesNotExist(f"Scoped Role for template {template_name!r} does not exist; run sync_roles.")
        Grant.objects.get_or_create(principal_user=user, role=role, scope_org=self.organization)

    def _unmirror_grant(self, user: User, template_name: str) -> None:
        """Drop the scoped ``Role`` grant for *template_name*, if it exists.

        Revocation is deliberately tolerant of a missing Role: a template that
        exists in config but was never provisioned has no Grant to remove, and
        a role-editor save must not 500 because of that.
        """
        role = self._role_for(template_name)
        if role is None:
            return
        Grant.objects.filter(principal_user=user, role=role, scope_org=self.organization).delete()
