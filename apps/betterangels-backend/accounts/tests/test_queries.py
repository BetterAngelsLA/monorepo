from unittest.mock import ANY

import time_machine
from django.test import ignore_warnings
from model_bakery import baker
from organizations.models import OrganizationUser
from unittest_parametrize import ParametrizedTestCase, parametrize

from accounts.enums import OrgRoleEnum
from accounts.groups import ORG_ADMIN, ORG_SUPERUSER
from accounts.models import Role, User
from accounts.permissions import UserOrganizationPermissions
from accounts.role_manager import OrgRoleManager
from accounts.services import grant_create
from common.tests.utils import GraphQLBaseTestCase, make_legacy_only_holder
from notes.groups import CASEWORKER, CASEWORKER_ROLE
from shelters.groups import SHELTER_OPERATOR

from .baker_recipes import organization_recipe, permission_group_recipe


def _perm_value(p: str) -> str:
    """Extract the ``"app_label.codename"`` string from a permission item.

    :class:`~django.db.models.TextChoices` members carry their value in
    ``.value``; plain strings (from model ``PermissionSet``-backed perms)
    are returned as-is.
    """
    return p.value if hasattr(p, "value") else p  # type: ignore[union-attr,return-value]


@ignore_warnings(category=UserWarning)
class CurrentUserGraphQLTests(GraphQLBaseTestCase, ParametrizedTestCase):
    def test_anonymous_user_query(self) -> None:
        """
        Test querying the currentUser with an anonymous user.
        Expect a single error indicating the user is not logged in and
        that no user data is returned.
        """
        query = """
        query {
            currentUser {
                email
                username
            }
        }
        """

        response = self.execute_graphql(query)

        self.assertGraphQLUnauthenticated(response)

    @parametrize(
        ("organization_count, is_outreach_authorized, expected_query_count"),
        [
            (0, False, 5),
            (1, False, 5),
            (2, False, 5),
        ],
    )
    def test_logged_in_user_query(
        self,
        organization_count: int,
        is_outreach_authorized: bool,
        expected_query_count: int,
    ) -> None:
        """
        Test querying the currentUser with a logged-in user.
        Expect no errors and the currentUser data to match the logged-in user's details.
        """
        user = baker.make(
            User,
            email="test@example.com",
            username="testuser",
            has_accepted_tos=True,
            has_accepted_privacy_policy=True,
        )
        self.graphql_client.force_login(user)

        expected_organizations = []

        for _ in range(organization_count):
            organization = organization_recipe.make()
            baker.make(OrganizationUser, user=user, organization=organization)
            permission_group_recipe.make(organization=organization)
            expected_organizations.append({"id": str(organization.pk), "name": organization.name})

        query = """
            query {
                currentUser {
                    username
                    firstName
                    lastName
                    middleName
                    email
                    hasAcceptedTos
                    hasAcceptedPrivacyPolicy
                    isHmisUser
                    isOutreachAuthorized
                    organizations: organizationsOrganization {
                        id
                        name
                    }
                }
            }
        """

        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query)

        self.assertIsNone(response.get("errors"), "Expected no errors in the response")
        self.assertIn(
            "currentUser",
            response["data"],
            "'currentUser' data should be present in the response",
        )
        self.assertIsNotNone(response["data"]["currentUser"], "'currentUser' data should not be None")
        self.assertEqual(
            response["data"]["currentUser"]["email"],
            user.email,
            "Email does not match the logged-in user",
        )
        self.assertEqual(
            response["data"]["currentUser"]["username"],
            user.username,
            "Username does not match the logged-in user",
        )
        self.assertEqual(
            response["data"]["currentUser"]["firstName"],
            user.first_name,
        )
        self.assertEqual(
            response["data"]["currentUser"]["lastName"],
            user.last_name,
        )
        self.assertEqual(
            response["data"]["currentUser"]["middleName"],
            user.middle_name,
        )
        self.assertEqual(
            response["data"]["currentUser"]["isOutreachAuthorized"],
            is_outreach_authorized,
        )
        self.assertFalse(response["data"]["currentUser"]["isHmisUser"])
        self.assertEqual(
            response["data"]["currentUser"]["hasAcceptedTos"],
            user.has_accepted_tos,
        )
        self.assertEqual(
            response["data"]["currentUser"]["hasAcceptedPrivacyPolicy"],
            user.has_accepted_privacy_policy,
        )
        self.assertEqual(
            len(response["data"]["currentUser"]["organizations"]),
            organization_count,
        )
        self.assertCountEqual(response["data"]["currentUser"]["organizations"], expected_organizations)

    def test_is_outreach_authorized_reads_grants_not_legacy_perm_groups(self) -> None:
        """The deprecated field follows the grant predicate, not PermissionGroup rows."""
        legacy_only = make_legacy_only_holder(
            organization=self.org_1,
            template_name=CASEWORKER.name,
            user=baker.make(User),
        )
        grant_only = baker.make(User)
        self.org_1.add_user(grant_only)
        grant_create(
            user=grant_only,
            role=Role.objects.get(name=CASEWORKER_ROLE.name),
            scope_org=self.org_1,
        )

        query = """
            query {
                currentUser {
                    isOutreachAuthorized
                }
            }
        """

        self.graphql_client.force_login(legacy_only)
        legacy_response = self.execute_graphql(query)
        self.assertFalse(legacy_response["data"]["currentUser"]["isOutreachAuthorized"])

        self.graphql_client.force_login(grant_only)
        grant_response = self.execute_graphql(query)
        self.assertTrue(grant_response["data"]["currentUser"]["isOutreachAuthorized"])

    def test_logged_in_hmis_user_query(self) -> None:
        self.graphql_client.force_login(self.user_map["org_1_case_manager_1"])
        self._setup_hmis_session()

        query = """
            query {
                currentUser {
                    isHmisUser
                }
            }
        """

        response = self.execute_graphql(query)
        self.assertTrue(response["data"]["currentUser"]["isHmisUser"])

    @parametrize(
        ("user_role", "templates"),
        [
            (OrgRoleEnum.MEMBER, []),
            (OrgRoleEnum.ADMIN, [CASEWORKER, ORG_ADMIN]),
            (OrgRoleEnum.SUPERUSER, [CASEWORKER, ORG_SUPERUSER]),
        ],
    )
    def test_logged_in_user_org_permissions_query(self, user_role: OrgRoleEnum, templates: list) -> None:
        user = baker.make(User)
        org_1 = organization_recipe.make(name="o1")
        org_2 = organization_recipe.make(name="o2")
        org_1.add_user(user)
        org_2.add_user(user)

        omb = OrgRoleManager(org_1)

        self.graphql_client.force_login(user)

        query = """
            query {
                currentUser {
                    firstName
                    organizations: organizationsOrganization {
                        name
                        permissions
                    }
                }
            }
        """

        # EFFECTIVE per-org report (ADR 0001 §5.2): user fetch + finite
        # switchable-org-list filter + organization_effective_permissions()
        # (switchable org_ids materialize + the batched four-query scoped report
        # + the memoized two-query global probe).  Bounded and flat in the org
        # count — computed once per request and memoized on the user instance.
        expected_query_count = 9

        if templates:
            omb.add_roles(user, *templates)

        # This test verifies org-scoped permissions specifically.  We compute
        # the expected set from the same templates passed to add_roles(),
        # filtering to the UserOrganizationPermissions namespace so the
        # assertion stays exact without being polluted by model-level or
        # non-DB-backed permissions.
        org_perm_values = {p.value for p in UserOrganizationPermissions}
        expected_org_perms = sorted(
            _perm_value(p) for t in templates for p in t.permissions if _perm_value(p) in org_perm_values
        )

        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query)

        org_perms = {o["name"]: sorted(o["permissions"]) for o in response["data"]["currentUser"]["organizations"]}
        self.assertEqual(
            sorted(p for p in org_perms["o1"] if p in org_perm_values),
            expected_org_perms,
        )
        self.assertEqual(org_perms["o2"], [])


class OrganizationMemberQueryTestCase(GraphQLBaseTestCase, ParametrizedTestCase):
    def setUp(self) -> None:
        super().setUp()

        self.org_member = baker.make(User, first_name="member")
        self.org_admin = baker.make(User, first_name="ad", last_name="min", email="ad@org.co")
        self.org_superuser = baker.make(User, first_name="superuser")

        self.org = organization_recipe.make(name="org", owner=self.org_admin)

        self.org.add_user(self.org_member)
        self.org.add_user(self.org_superuser)

        omb = OrgRoleManager(self.org)
        omb.add_roles(self.org_superuser, CASEWORKER, ORG_SUPERUSER)

        another_org = organization_recipe.make(name="another_org")
        another_org.add_user(baker.make(User))

    @time_machine.travel("07-22-2025 10:00:00+00:00", tick=False)
    def test_organization_member_query(self) -> None:
        self.graphql_client.force_login(self.org_member)
        self.graphql_client.logout()
        self.graphql_client.force_login(self.org_admin)

        query = """
            query ($organizationId: String!, $userId: String!) {
                organizationMember(organizationId: $organizationId, userId: $userId) {
                    id
                    email
                    firstName
                    lastName
                    lastLogin
                    dateJoined
                    memberRole
                }
            }
        """

        variables = {
            "organizationId": str(self.org.pk),
            "userId": str(self.org_admin.pk),
        }

        with self.assertNumQueriesWithoutCache(6):
            response = self.execute_graphql(query, variables)

        expected_member = {
            "id": str(self.org_admin.pk),
            "email": "ad@org.co",
            "firstName": "ad",
            "lastName": "min",
            "lastLogin": "2025-07-22T10:00:00+00:00",
            "dateJoined": ANY,
            "memberRole": OrgRoleEnum.ADMIN.name,
        }

        self.assertEqual(response["data"]["organizationMember"], expected_member)
        self.assertIsNotNone(response["data"]["organizationMember"]["dateJoined"])

    def test_organization_member_query_returns_every_permission_template(self) -> None:
        """A member holding more than one template gets all of them, alphabetically."""
        self.graphql_client.force_login(self.org_admin)

        org = organization_recipe.make(
            name="multi-preset org",
            owner=self.org_admin,
            preset_names=["outreach", "shelter"],
        )
        member = baker.make(User, first_name="multi")
        org.add_user(member)
        OrgRoleManager(org).add_roles(member, SHELTER_OPERATOR, CASEWORKER)

        query = """
            query ($organizationId: String!, $userId: String!) {
                organizationMember(organizationId: $organizationId, userId: $userId) {
                    permissionTemplates
                }
            }
        """

        response = self.execute_graphql(
            query,
            variables={"organizationId": str(org.pk), "userId": str(member.pk)},
        )

        self.assertEqual(
            response["data"]["organizationMember"]["permissionTemplates"],
            ["CASEWORKER", "SHELTER_OPERATOR"],
        )

    def test_organization_members_query(self) -> None:
        self.graphql_client.force_login(self.org_admin)

        query = """
            query ($organizationId: String!) {
                organizationMembers(organizationId: $organizationId) {
                    totalCount
                    results {
                        id
                        dateJoined
                        memberRole
                    }
                }
            }
        """

        variables = {"organizationId": str(self.org.pk)}

        with self.assertNumQueriesWithoutCache(7):
            response = self.execute_graphql(query, variables)

        expected_members = zip(
            [str(self.org_member.pk), str(self.org_admin.pk), str(self.org_superuser.pk)],
            [OrgRoleEnum.MEMBER.name, OrgRoleEnum.ADMIN.name, OrgRoleEnum.SUPERUSER.name],
        )
        actual_members = zip(
            [m["id"] for m in response["data"]["organizationMembers"]["results"]],
            [m["memberRole"] for m in response["data"]["organizationMembers"]["results"]],
        )
        self.assertEqual(response["data"]["organizationMembers"]["totalCount"], 3)
        self.assertCountEqual(expected_members, actual_members)

    @parametrize(
        "search_term, expected_match, expected_min_total_count",
        [
            ("jo smi", ("John", "Smith"), None),
            ("john s", ("John", "Smith"), None),
            ("s", None, 3),
        ],
    )
    def test_organization_members_search(
        self,
        search_term: str,
        expected_match: tuple[str, str] | None,
        expected_min_total_count: int | None,
    ) -> None:
        self.graphql_client.force_login(self.org_admin)

        john_user = baker.make(User, first_name="John", last_name="Smith", email="john.smith@example.com")
        non_match_user = baker.make(User, first_name="Johnny", last_name="Doe", email="johnny.doe@example.com")

        self.org.add_user(john_user)
        self.org.add_user(non_match_user)

        query = """
            query ($organizationId: String!, $filters: OrganizationMemberFilter) {
                organizationMembers(
                    organizationId: $organizationId,
                    filters: $filters
                ) {
                    totalCount
                    results {
                        firstName
                        lastName
                        dateJoined
                    }
                }
            }
        """

        response = self.execute_graphql(
            query,
            variables={
                "organizationId": str(self.org.pk),
                "filters": {"search": search_term},
            },
        )

        members = response["data"]["organizationMembers"]
        if expected_match is None:
            self.assertIsNotNone(expected_min_total_count)
            self.assertGreaterEqual(members["totalCount"], expected_min_total_count)
            return

        results = members["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["firstName"], expected_match[0])
        self.assertEqual(results[0]["lastName"], expected_match[1])
        self.assertTrue(
            all(member["dateJoined"] is not None for member in response["data"]["organizationMembers"]["results"])
        )

    def test_organization_members_org_type_filter(self) -> None:
        """Filtering by orgType returns only users with templates from that org type."""
        self.graphql_client.force_login(self.org_admin)

        # Create a dedicated user with CASEWORKER (outreach) template
        caseworker_user = baker.make(User, first_name="Caseworker")
        self.org.add_user(caseworker_user)
        OrgRoleManager(self.org).add_roles(caseworker_user, CASEWORKER)

        query = """
            query ($organizationId: String!, $orgType: OrgTypeEnum) {
                organizationMembers(
                    organizationId: $organizationId,
                    orgType: $orgType
                ) {
                    totalCount
                    results {
                        id
                        memberRole
                        permissionTemplates
                    }
                }
            }
        """

        # Filter by OUTREACH — should return org_admin (CASEWORKER + ORG_ADMIN),
        # org_superuser (CASEWORKER + ORG_SUPERUSER), and the new caseworker_user.
        # org_member (no templates) should be excluded.
        response = self.execute_graphql(
            query,
            variables={
                "organizationId": str(self.org.pk),
                "orgType": "OUTREACH",
            },
        )

        results = response["data"]["organizationMembers"]["results"]
        self.assertEqual(response["data"]["organizationMembers"]["totalCount"], 3)
        result_ids = {r["id"] for r in results}
        self.assertIn(str(caseworker_user.pk), result_ids)
        self.assertIn(str(self.org_admin.pk), result_ids)
        self.assertIn(str(self.org_superuser.pk), result_ids)
        self.assertNotIn(str(self.org_member.pk), result_ids)

        # Without filter — all 4 members should be returned
        response_all = self.execute_graphql(
            query,
            variables={
                "organizationId": str(self.org.pk),
            },
        )
        self.assertEqual(response_all["data"]["organizationMembers"]["totalCount"], 4)

    def test_organization_members_permission_template_filter(self) -> None:
        """Filtering by permissionTemplate returns only users with that specific template."""
        self.graphql_client.force_login(self.org_admin)

        # Create a dedicated user with CASEWORKER template
        caseworker_user = baker.make(User, first_name="Caseworker")
        self.org.add_user(caseworker_user)
        OrgRoleManager(self.org).add_roles(caseworker_user, CASEWORKER)

        query = """
            query ($organizationId: String!, $permissionTemplate: PermissionTemplateEnum) {
                organizationMembers(
                    organizationId: $organizationId,
                    permissionTemplate: $permissionTemplate
                ) {
                    totalCount
                    results {
                        id
                        memberRole
                        permissionTemplates
                    }
                }
            }
        """

        # Filter by CASEWORKER — should return org_admin, org_superuser, and caseworker_user.
        # org_member (no templates) should be excluded.
        response = self.execute_graphql(
            query,
            variables={
                "organizationId": str(self.org.pk),
                "permissionTemplate": "CASEWORKER",
            },
        )

        results = response["data"]["organizationMembers"]["results"]
        self.assertEqual(response["data"]["organizationMembers"]["totalCount"], 3)
        result_ids = {r["id"] for r in results}
        self.assertIn(str(caseworker_user.pk), result_ids)
        self.assertIn(str(self.org_admin.pk), result_ids)
        self.assertIn(str(self.org_superuser.pk), result_ids)
        self.assertNotIn(str(self.org_member.pk), result_ids)

        # Filter by SHELTER_OPERATOR — no one in this org has it
        response_empty = self.execute_graphql(
            query,
            variables={
                "organizationId": str(self.org.pk),
                "permissionTemplate": "SHELTER_OPERATOR",
            },
        )
        self.assertEqual(response_empty["data"]["organizationMembers"]["totalCount"], 0)

    def test_member_permission_templates_read_grants_not_legacy_perm_groups(self) -> None:
        """The filter and field read the grant arm, not left-over PermissionGroup rows."""
        self.graphql_client.force_login(self.org_admin)

        grant_only = baker.make(User, first_name="GrantOnly")
        self.org.add_user(grant_only)
        grant_create(
            user=grant_only,
            role=Role.objects.get(name=CASEWORKER_ROLE.name),
            scope_org=self.org,
        )
        legacy_only = make_legacy_only_holder(
            organization=self.org,
            template_name=CASEWORKER.name,
            user=baker.make(User, first_name="LegacyOnly"),
        )

        query = """
            query ($organizationId: String!, $legacyId: String!, $grantId: String!) {
                organizationMembers(
                    organizationId: $organizationId,
                    permissionTemplate: CASEWORKER
                ) {
                    results {
                        id
                        permissionTemplates
                    }
                }
                legacy: organizationMember(organizationId: $organizationId, userId: $legacyId) {
                    permissionTemplates
                }
                granted: organizationMember(organizationId: $organizationId, userId: $grantId) {
                    permissionTemplates
                }
            }
        """

        response = self.execute_graphql(
            query,
            variables={
                "organizationId": str(self.org.pk),
                "legacyId": str(legacy_only.pk),
                "grantId": str(grant_only.pk),
            },
        )

        results = response["data"]["organizationMembers"]["results"]
        result_ids = {r["id"]: r["permissionTemplates"] for r in results}
        self.assertIn(str(grant_only.pk), result_ids)
        self.assertEqual(result_ids[str(grant_only.pk)], ["CASEWORKER"])
        self.assertNotIn(str(legacy_only.pk), result_ids)
        self.assertEqual(response["data"]["legacy"]["permissionTemplates"], [])
        self.assertEqual(response["data"]["granted"]["permissionTemplates"], ["CASEWORKER"])
