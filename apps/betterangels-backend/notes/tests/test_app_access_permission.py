from accounts.groups import ORG_ADMIN, ORG_ADMIN_ROLE, ORG_SUPERUSER, ORG_SUPERUSER_ROLE
from accounts.permissions import UserOrganizationPermissions
from notes.groups import CASEWORKER, CASEWORKER_ROLE, HMIS_MEMBER, HMIS_MEMBER_ROLE
from shelters.groups import (
    GLOBAL_SHELTER_OPERATOR,
    GLOBAL_SHELTER_OPERATOR_ROLE,
    SHELTER_OPERATOR,
    SHELTER_OPERATOR_ROLE,
)

APP_ACCESS = UserOrganizationPermissions.ACCESS_BETTERANGELS_APP.value


def test_betterangels_app_access_is_on_outreach_and_hmis_member_roles() -> None:
    for role in (CASEWORKER, CASEWORKER_ROLE, HMIS_MEMBER, HMIS_MEMBER_ROLE):
        assert APP_ACCESS in role.permissions


def test_non_mobile_roles_do_not_get_betterangels_app_access() -> None:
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
        assert APP_ACCESS not in role.permissions
