from accounts.permissions import UserOrganizationPermissions
from notes.groups import CASEWORKER, CASEWORKER_ROLE, HMIS_MEMBER, HMIS_MEMBER_ROLE
from shelters.groups import SHELTER_OPERATOR, SHELTER_OPERATOR_ROLE

APP_ACCESS = UserOrganizationPermissions.ACCESS_BETTERANGELS_APP.value


def test_betterangels_app_access_is_on_outreach_and_hmis_member_roles() -> None:
    for role in (CASEWORKER, CASEWORKER_ROLE, HMIS_MEMBER, HMIS_MEMBER_ROLE):
        assert APP_ACCESS in role.permissions


def test_other_member_roles_do_not_get_betterangels_app_access() -> None:
    for role in (SHELTER_OPERATOR, SHELTER_OPERATOR_ROLE):
        assert APP_ACCESS not in role.permissions
