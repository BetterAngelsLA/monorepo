from django.test import TestCase
from model_bakery import baker

from accounts.groups import ORG_ADMIN, ORG_ADMIN_ROLE, ORG_SUPERUSER, ORG_SUPERUSER_ROLE
from accounts.models import User
from accounts.permissions import UserOrganizationPermissions
from accounts.role_manager import OrgRoleManager
from accounts.selectors import organization_effective_permissions
from accounts.services import sync_roles
from accounts.tests.baker_recipes import organization_recipe
from notes.groups import CASEWORKER, CASEWORKER_ROLE, HMIS_MEMBER, HMIS_MEMBER_ROLE
from shelters.groups import (
    GLOBAL_SHELTER_OPERATOR,
    GLOBAL_SHELTER_OPERATOR_ROLE,
    SHELTER_OPERATOR,
    SHELTER_OPERATOR_ROLE,
)

APP_ACCESS = UserOrganizationPermissions.ACCESS_BETTERANGELS_APP.value


class AppAccessRoleDefinitionsTestCase(TestCase):
    def test_betterangels_app_access_is_on_outreach_and_hmis_member_roles(self) -> None:
        for role in (CASEWORKER, CASEWORKER_ROLE, HMIS_MEMBER, HMIS_MEMBER_ROLE):
            self.assertIn(APP_ACCESS, role.permissions)

    def test_non_mobile_roles_do_not_get_betterangels_app_access(self) -> None:
        """Org admins use the admin portal; mobile access is a member-role grant.

        An admin who also works in the mobile app should also hold Caseworker or
        HMIS Member.  Keeping these role families separate makes the app-entry
        decision deliberate rather than implied by admin privilege.
        """
        for role in (
            ORG_ADMIN,
            ORG_SUPERUSER,
            ORG_ADMIN_ROLE,
            ORG_SUPERUSER_ROLE,
            SHELTER_OPERATOR,
            SHELTER_OPERATOR_ROLE,
            GLOBAL_SHELTER_OPERATOR,
            GLOBAL_SHELTER_OPERATOR_ROLE,
        ):
            self.assertNotIn(APP_ACCESS, role.permissions)


class AppAccessEffectivePermissionsTestCase(TestCase):
    """The Expo gate reads effective permissions, not just role definitions."""

    def setUp(self) -> None:
        sync_roles()

    def test_hmis_member_effective_permissions_include_app_access(self) -> None:
        organization = organization_recipe.make(preset_names=["hmis"], owner_roles=())
        member = baker.make(User)
        organization.add_user(member)
        OrgRoleManager(organization).add_roles(member, HMIS_MEMBER)

        effective = organization_effective_permissions(member).get(organization.id, [])

        self.assertIn(APP_ACCESS, effective)
