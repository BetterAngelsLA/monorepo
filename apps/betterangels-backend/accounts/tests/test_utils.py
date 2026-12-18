from django.test import TestCase
from model_bakery import baker
from organizations.models import Organization
from unittest_parametrize import ParametrizedTestCase

from accounts.groups import ORG_ADMIN, ORG_SUPERUSER
from accounts.models import Role, User
from accounts.role_manager import OrgRoleManager
from common.permissions.config import TemplateConfig
from notes.groups import CASEWORKER

from .baker_recipes import organization_recipe


class OrgRoleManagerTestCase(ParametrizedTestCase, TestCase):
    """OrgRoleManager is grant-only: add/remove/clear operate on scoped Grants."""

    def setUp(self) -> None:
        super().setUp()

        self.user = baker.make(User)
        self.org_1 = organization_recipe.make(name="o1")
        self.org_2 = organization_recipe.make(name="o2")
        self.org_1.add_user(self.user)
        self.org_2.add_user(self.user)
        self.omb_2 = OrgRoleManager(self.org_2)

        self.omb_2.add_roles(self.user, CASEWORKER, ORG_SUPERUSER)

    def _has_grant(self, org: Organization, role_name: str) -> bool:
        """Whether *user* holds the scoped ``Role`` ``Grant`` at *org*."""
        return self.user.grants.filter(scope_org=org, role__name=role_name).exists()

    def test_set_role(self) -> None:
        omb = OrgRoleManager(self.org_1)

        self.assertFalse(self._has_grant(self.org_1, ORG_ADMIN.name))
        self.assertFalse(self._has_grant(self.org_1, ORG_SUPERUSER.name))

        omb.add_roles(self.user, CASEWORKER, ORG_ADMIN)
        self.assertTrue(self._has_grant(self.org_1, CASEWORKER.name))
        self.assertTrue(self._has_grant(self.org_1, ORG_ADMIN.name))
        self.assertFalse(self._has_grant(self.org_1, ORG_SUPERUSER.name))

        omb.replace_roles(self.user, CASEWORKER, ORG_SUPERUSER)
        self.assertFalse(self._has_grant(self.org_1, ORG_ADMIN.name))
        self.assertTrue(self._has_grant(self.org_1, ORG_SUPERUSER.name))

    def test_remove_roles(self) -> None:
        """remove_roles removes only the specified templates, leaving others."""
        omb = OrgRoleManager(self.org_2)

        self.assertTrue(self._has_grant(self.org_2, CASEWORKER.name))
        self.assertTrue(self._has_grant(self.org_2, ORG_SUPERUSER.name))

        omb.remove_roles(self.user, ORG_SUPERUSER)
        self.assertTrue(self._has_grant(self.org_2, CASEWORKER.name))
        self.assertFalse(self._has_grant(self.org_2, ORG_SUPERUSER.name))

        omb.remove_roles(self.user, CASEWORKER)
        self.assertFalse(self._has_grant(self.org_2, CASEWORKER.name))

    def test_clear_roles(self) -> None:
        self.assertTrue(self._has_grant(self.org_2, CASEWORKER.name))
        self.assertTrue(self._has_grant(self.org_2, ORG_SUPERUSER.name))

        self.omb_2.clear_roles(self.user)

        self.assertFalse(self._has_grant(self.org_2, CASEWORKER.name))
        self.assertFalse(self._has_grant(self.org_2, ORG_SUPERUSER.name))
        self.assertFalse(self._has_grant(self.org_2, ORG_ADMIN.name))

    def test_missing_scoped_role_fails_loudly(self) -> None:
        """An unprovisioned role must not make add_roles report success."""
        missing = TemplateConfig(name="Not Provisioned", permissions=[])

        with self.assertRaises(Role.DoesNotExist):
            self.omb_2.add_roles(self.user, missing)

        self.assertFalse(self.user.grants.filter(scope_org=self.org_2, role__name=missing.name).exists())

    def test_removing_a_missing_scoped_role_is_a_noop(self) -> None:
        """A stale config entry must not 500 a role-editor save that revokes it."""
        missing = TemplateConfig(name="Not Provisioned", permissions=[])

        self.omb_2.remove_roles(self.user, missing)

        self.assertTrue(self._has_grant(self.org_2, CASEWORKER.name))
        self.assertTrue(self._has_grant(self.org_2, ORG_SUPERUSER.name))
