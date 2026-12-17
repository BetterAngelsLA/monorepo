from typing import Any, Optional
from unittest.mock import ANY

import time_machine
from deepdiff import DeepDiff
from django.test import ignore_warnings
from model_bakery import baker
from unittest_parametrize import parametrize

from accounts.models import PermissionGroup, User
from accounts.tests.baker_recipes import organization_recipe
from common.tests.utils import GraphQLBaseTestCase
from notes.enums import ServiceRequestStatusEnum
from notes.models import (
    Note,
    OrganizationService,
    OrganizationServiceCategory,
    ServiceRequest,
)
from notes.tests.utils import NoteGraphQLBaseTestCase
from tasks.tests.utils import TaskGraphQLUtilsMixin


@ignore_warnings(category=UserWarning)
@time_machine.travel("2024-03-11T10:11:12+00:00", tick=False)
class NoteQueryTestCase(NoteGraphQLBaseTestCase, TaskGraphQLUtilsMixin):
    def setUp(self) -> None:
        super().setUp()
        self.graphql_client.force_login(self.org_1_case_manager_1)

    def test_note_query(self) -> None:
        note_id = self.note["id"]
        task = self.create_task_fixture({"summary": "task summary", "note": note_id})["data"]["createTask"]
        # Build LocationInput for the fixture
        json_address_input, _ = self._get_address_inputs()
        location_input = {
            "address": json_address_input,
            "point": self.point,
            "pointOfInterest": self.point_of_interest,
        }
        # Update scalar fields
        self._update_note_fixture(
            {
                "id": note_id,
                "interactedAt": "2024-03-12T11:12:13+00:00",
                "isSubmitted": False,
                "privateDetails": "Updated private details",
                "publicDetails": "Updated public details",
                "purpose": "Updated Note",
                "teamId": str(self.org_1_team_1.pk),
            }
        )
        # Update location via dedicated mutation
        self._update_note_location_fixture({"id": note_id, "location": location_input})

        # Add purposes and next steps
        note = Note.objects.get(pk=note_id)
        self.provided_services = [baker.make(ServiceRequest, service=OrganizationService.objects.get(label="Book"))]
        self.requested_services = [baker.make(ServiceRequest, service=OrganizationService.objects.get(label="Tarp"))]
        note.provided_services.set(self.provided_services)
        note.requested_services.set(self.requested_services)

        query = f"""
            query ($id: ID!) {{
                note(pk: $id) {{
                    {self.note_fields}
                }}
            }}
        """

        variables = {"id": note_id}
        expected_query_count = 8

        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables)

        note = response["data"]["note"]
        expected_note = {
            "id": note_id,
            "clientProfile": {"id": str(self.client_profile_1.pk)},
            "createdBy": {"id": str(self.org_1_case_manager_1.pk)},
            "interactedAt": "2024-03-12T11:12:13+00:00",
            "isSubmitted": False,
            "privateDetails": "Updated private details",
            "publicDetails": "Updated public details",
            "purpose": "Updated Note",
            "team": {"id": str(self.org_1_team_1.pk), "name": self.org_1_team_1.name},
            "location": {
                "id": ANY,
                "address": {
                    "street": self.address.street,
                    "city": self.address.city,
                    "state": self.address.state,
                    "zipCode": self.address.zip_code,
                },
                "point": self.point,
                "pointOfInterest": self.point_of_interest,
            },
            "providedServices": [
                {
                    "id": str(self.provided_services[0].id),
                    "service": {"id": ANY, "label": "Book"},
                    "dueBy": self.provided_services[0].due_by,
                    "status": ServiceRequestStatusEnum(self.provided_services[0].status).name,
                }
            ],
            "requestedServices": [
                {
                    "id": str(self.requested_services[0].id),
                    "service": {"id": ANY, "label": "Tarp"},
                    "dueBy": self.requested_services[0].due_by,
                    "status": ServiceRequestStatusEnum(self.requested_services[0].status).name,
                }
            ],
            "tasks": [{"id": str(task["id"]), "summary": "task summary"}],
        }
        note_differences = DeepDiff(
            expected_note,
            note,
            ignore_order=True,
            exclude_regex_paths=[r"\['id'\]$"],
        )
        self.assertFalse(note_differences)

    def test_notes_query(self) -> None:
        query = f"""
            query ($offset: Int, $limit: Int) {{
                notes (pagination: {{offset: $offset, limit: $limit}}) {{
                    totalCount
                    pageInfo {{
                        limit
                        offset
                    }}
                    results {{
                        {self.note_fields}
                    }}
                }}
            }}
        """
        expected_query_count = 9
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables={"offset": 0, "limit": 10})

        self.assertEqual(response["data"]["notes"]["totalCount"], 1)
        self.assertEqual(response["data"]["notes"]["pageInfo"], {"limit": 10, "offset": 0})

        notes = response["data"]["notes"]["results"]
        note_differences = DeepDiff(self.note, notes[0], ignore_order=True)
        self.assertFalse(note_differences)

    @parametrize(
        ("authors, expected_results_count, expected_note_labels"),
        [
            ([], 3, ["note", "note_2", "note_3"]),
            (["org_1_case_manager_1"], 1, ["note"]),
            (["org_1_case_manager_2"], 2, ["note_2", "note_3"]),
            (["org_2_case_manager_1"], 0, []),
            (["org_1_case_manager_2", "org_2_case_manager_1"], 2, ["note_2", "note_3"]),
        ],
    )
    def test_notes_query_authors_filter(
        self,
        authors: list[str],
        expected_results_count: int,
        expected_note_labels: list[str],
    ) -> None:
        self.graphql_client.force_login(self.org_1_case_manager_2)
        # self.note is created in the setup block by self.org_1_case_manager_1 for self.client_profile_1
        self.note_2 = self._create_note_fixture(
            {
                "purpose": "Client 1's Note",
                "clientProfile": self.client_profile_1.pk,
                "organizationId": str(self.org_1.pk),
            }
        )["data"]["createNote"]
        self.note_3 = self._create_note_fixture(
            {
                "purpose": "Client 2's Note",
                "clientProfile": self.client_profile_2.pk,
                "organizationId": str(self.org_1.pk),
            }
        )["data"]["createNote"]

        filters = {"authors": [self.user_map[author].pk for author in authors]}

        query = """
            query ($filters: NoteFilter) {
                notes (filters: $filters) {
                    totalCount
                    results{
                        id
                    }
                }
            }
        """

        with self.assertNumQueriesWithoutCache(6):
            response = self.execute_graphql(query, variables={"filters": filters})

        self.assertEqual(response["data"]["notes"]["totalCount"], expected_results_count)

        expected_ids = [getattr(self, label)["id"] for label in expected_note_labels]
        actual_ids = [n["id"] for n in response["data"]["notes"]["results"]]
        self.assertCountEqual(expected_ids, actual_ids)

    @parametrize(
        ("organizations, expected_results_count, expected_note_labels"),
        [
            ([], 3, ["note", "note_2", "note_3"]),
            (["org_1"], 1, ["note"]),
            (["org_2"], 2, ["note_2", "note_3"]),
            (["org_1", "org_2"], 3, ["note", "note_2", "note_3"]),
        ],
    )
    def test_notes_query_organizations_filter(
        self,
        organizations: list[str],
        expected_results_count: int,
        expected_note_labels: list[str],
    ) -> None:
        self.graphql_client.force_login(self.org_2_case_manager_1)
        # self.note is created in the setup block by self.org_1_case_manager_1 for self.client_profile_1
        self.note_2 = self._create_note_fixture(
            {
                "purpose": "Client 1's Note",
                "clientProfile": self.client_profile_1.pk,
                "organizationId": str(self.org_2.pk),
            }
        )["data"]["createNote"]
        self.note_3 = self._create_note_fixture(
            {
                "purpose": "Client 2's Note",
                "clientProfile": self.client_profile_2.pk,
                "organizationId": str(self.org_2.pk),
            }
        )["data"]["createNote"]

        filters = {"organizations": [getattr(self, f"{org}").pk for org in organizations]}

        query = """
            query ($filters: NoteFilter) {
                notes (filters: $filters) {
                    totalCount
                    results{
                        id
                    }
                }
            }
        """

        with self.assertNumQueriesWithoutCache(6):
            response = self.execute_graphql(query, variables={"filters": filters})

        self.assertEqual(response["data"]["notes"]["totalCount"], expected_results_count)

        expected_ids = [getattr(self, label)["id"] for label in expected_note_labels]
        actual_ids = [n["id"] for n in response["data"]["notes"]["results"]]
        self.assertCountEqual(expected_ids, actual_ids)

    def test_note_query_legacy_team_selection_still_resolves(self) -> None:
        """The exact selection shipped in native app builds must keep validating.

        Every ``currentTeam`` block in those builds is ``{ id slug name }``, so
        ``currentTeam`` and ``slug`` have to survive together — removing either one
        fails the whole document. Both go in #2342, once no build selects them.
        """
        self._update_note_fixture({"id": self.note["id"], "teamId": str(self.org_1_team_1.pk)})

        query = """
            query ($id: ID!) {
                note(pk: $id) {
                    team { id name }
                    currentTeam { id slug name }
                }
            }
        """
        response = self.execute_graphql(query, {"id": self.note["id"]})

        note = response["data"]["note"]
        self.assertEqual(note["team"], {"id": str(self.org_1_team_1.pk), "name": self.org_1_team_1.name})
        self.assertEqual(
            note["currentTeam"],
            {"id": str(self.org_1_team_1.pk), "slug": None, "name": self.org_1_team_1.name},
        )

    @parametrize(
        ("team_labels, expected_results_count, expected_note_labels"),
        [
            ([], 3, ["note", "note_2", "note_3"]),
            (["org_1_team_1", "org_1_team_2"], 2, ["note_2", "note_3"]),
            (["org_1_team_2"], 1, ["note_3"]),
        ],
    )
    def test_notes_query_teams_filter(
        self,
        team_labels: list[str],
        expected_results_count: int,
        expected_note_labels: list[str],
    ) -> None:
        self.graphql_client.force_login(self.org_1_case_manager_2)

        # self.note is created in the setup block by self.org_1_case_manager_1 for self.client_profile_1
        self.note_2 = self._create_note_fixture(
            {
                "purpose": "Client 1's Note",
                "clientProfile": self.client_profile_1.pk,
                "teamId": str(self.org_1_team_1.pk),
            }
        )["data"]["createNote"]
        self.note_3 = self._create_note_fixture(
            {
                "purpose": "Client 2's Note",
                "clientProfile": self.client_profile_2.pk,
                "teamId": str(self.org_1_team_2.pk),
            }
        )["data"]["createNote"]

        team_ids = [str(getattr(self, label).pk) for label in team_labels]
        filters = {"teamIds": team_ids}

        query = """
            query ($filters: NoteFilter) {
                notes (filters: $filters) {
                    totalCount
                    results{
                        id
                    }
                }
            }
        """

        with self.assertNumQueriesWithoutCache(6):
            response = self.execute_graphql(query, variables={"filters": filters})

        self.assertEqual(response["data"]["notes"]["totalCount"], expected_results_count)

        expected_ids = [getattr(self, label)["id"] for label in expected_note_labels]
        actual_ids = [n["id"] for n in response["data"]["notes"]["results"]]
        self.assertCountEqual(expected_ids, actual_ids)

    @parametrize(
        ("search_terms, expected_results_count, expected_note_labels"),
        [
            ("deets", 2, ["note_2", "note_3"]),  # Two notes have "deets" in public details
            ("deets coop", 1, ["note_2"]),  # One note has "deets" in public details and "coop" in client name
            ("more", 1, ["note_3"]),  # One note has "more" in public details
        ],
    )
    def test_notes_query_search_filter(
        self,
        search_terms: Optional[str],
        expected_results_count: int,
        expected_note_labels: list[str],
    ) -> None:
        self.graphql_client.force_login(self.org_1_case_manager_2)
        # self.note is created in the setup block by self.org_1_case_manager_1 for self.client_profile_1
        self.note_2 = self._create_note_fixture(
            {
                "purpose": "Client 1's Note",
                "publicDetails": "deets",
                "clientProfile": self.client_profile_1.pk,
            }
        )["data"]["createNote"]
        self.note_3 = self._create_note_fixture(
            {
                "purpose": "Client 2's Note",
                "publicDetails": "more deets",
                "clientProfile": self.client_profile_2.pk,
            }
        )["data"]["createNote"]

        query = """
            query ($filters: NoteFilter) {
                notes (filters: $filters) {
                    totalCount
                    results{
                        id
                    }
                }
            }
        """

        filters: dict[str, Any] = {"search": search_terms}

        expected_query_count = 6
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables={"filters": filters})

        self.assertEqual(response["data"]["notes"]["totalCount"], expected_results_count)

        expected_ids = [getattr(self, label)["id"] for label in expected_note_labels]
        actual_ids = [n["id"] for n in response["data"]["notes"]["results"]]
        self.assertCountEqual(expected_ids, actual_ids)

    def test_notes_query_order(self) -> None:
        """
        Assert that notes are returned in order of interacted_at timestamp, regardless of client
        """
        self.graphql_client.force_login(self.org_1_case_manager_2)

        older_note = self._create_note_fixture(
            {
                "purpose": "Client 1's Note",
                "clientProfile": self.client_profile_1.pk,
            }
        )["data"]["createNote"]
        self._update_note_fixture({"id": older_note["id"], "interactedAt": "2024-03-10T10:11:12+00:00"})

        oldest_note = self._create_note_fixture(
            {
                "purpose": "Client 2's Note",
                "clientProfile": self.client_profile_2.pk,
            }
        )["data"]["createNote"]
        self._update_note_fixture({"id": oldest_note["id"], "interactedAt": "2024-01-10T10:11:12+00:00"})

        query = """
            query Notes($ordering: [NoteOrder!]) {
                notes(ordering: $ordering) {
                    results{
                        id
                    }
                }
            }
        """

        # Test descending order
        expected_query_count = 5
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables={"ordering": [{"interactedAt": "DESC"}]})

        self.assertEqual(
            [n["id"] for n in response["data"]["notes"]["results"]],
            [self.note["id"], older_note["id"], oldest_note["id"]],
        )

        # Test ascending order
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables={"ordering": [{"interactedAt": "ASC"}]})

        self.assertEqual(
            [n["id"] for n in response["data"]["notes"]["results"]],
            [oldest_note["id"], older_note["id"], self.note["id"]],
        )


class OrganizationServiceQueryTestCase(GraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

        self.graphql_client.force_login(self.org_1_case_manager_1)

    def test_service_categories_query(self) -> None:
        query = """
            query (
                $ordering: [OrganizationServiceCategoryOrdering!]! = [],
                $subOrdering: [OrganizationServiceOrdering!]! = []
            ) {
                serviceCategories (ordering: $ordering) {
                    totalCount
                    results {
                        id
                        name
                        priority
                        services (ordering: $subOrdering) {
                            id
                            label
                            priority
                        }
                    }
                }
            }
        """
        variables = {
            "ordering": [{"priority": "ASC"}],
            "subOrdering": [{"priority": "ASC"}],
        }

        expected_query_count = 7

        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables)

        results = response["data"]["serviceCategories"]["results"]

        service_categories = OrganizationServiceCategory.objects.all()
        self.assertEqual(response["data"]["serviceCategories"]["totalCount"], service_categories.count())

        expected_categories = [{c.name: c.priority} for c in service_categories]
        actual_categories = [{c["name"]: c["priority"]} for c in results]
        self.assertCountEqual(expected_categories, actual_categories)


class OrganizationServiceCategoryQueryTestCase(GraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

        self.graphql_client.force_login(self.org_1_case_manager_1)

    def test_services_query(self) -> None:
        query = """
            query ($ordering: [OrganizationServiceOrdering!]! = []) {
                services (ordering: $ordering) {
                    totalCount
                    results {
                        id
                        priority
                        label
                        category {
                            id
                            name
                            priority
                        }
                    }
                }
            }
        """
        variables = {"ordering": [{"priority": "ASC"}]}

        expected_query_count = 6

        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables)

        results = response["data"]["services"]["results"]

        services = OrganizationService.objects.all()
        self.assertEqual(response["data"]["services"]["totalCount"], services.count())

        expected_services = [
            {s.label: {"priority": s.priority, "category": s.category.name if s.category else None}} for s in services
        ]
        actual_services = [
            {s["label"]: {"priority": s["priority"], "category": s["category"]["name"] if s["category"] else None}}
            for s in results
        ]
        self.assertCountEqual(expected_services, actual_services)


class InteractionAuthorQueryTestCase(GraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

        self.graphql_client.force_login(self.org_1_case_manager_1)

        self.authors_map = {
            "author_1": baker.make(User, first_name="Alexa", last_name="Danvers", middle_name="J."),
            "author_2": baker.make(User, first_name="Wanda", last_name="Maximoff", middle_name="A."),
            "author_3": baker.make(User, first_name="Alexandria", last_name="Daniels", middle_name="M."),
        }
        self.author_1 = self.authors_map["author_1"]
        self.author_2 = self.authors_map["author_2"]
        self.author_3 = self.authors_map["author_3"]
        self.non_author = baker.make(User, first_name="Alex", last_name="Johnson")

        self.author_org = organization_recipe.make(name="author org")
        self.author_org.add_user(self.author_1)
        self.author_org.add_user(self.author_2)
        self.author_org.add_user(self.author_3)
        # The caller has to be a member of the org whose roster they read.
        self.author_org.add_user(self.org_1_case_manager_1)

        self.outside_org = organization_recipe.make(name="outside org")
        self.outsider_author = baker.make(User, first_name="Alex", last_name="Outsider")
        self.outside_org.add_user(self.outsider_author)
        self.inactive_author = baker.make(User, first_name="Alex", last_name="Inactive", is_active=False)
        self.author_org.add_user(self.inactive_author)

    def test_interaction_authors(self) -> None:
        query = """
            query {
                interactionAuthors {
                    totalCount
                    results {
                        id
                        firstName
                        lastName
                        middleName
                    }
                }
            }
        """

        response = self.execute_graphql(query)
        results = response["data"]["interactionAuthors"]["results"]
        author_ids = [u["id"] for u in results]

        self.assertIn(str(self.author_1.pk), author_ids)
        self.assertNotIn(str(self.non_author.pk), author_ids)
        self.assertNotIn(str(self.outsider_author.pk), author_ids)
        self.assertNotIn(str(self.inactive_author.pk), author_ids)

        returned_author: dict = next((u for u in results if u["id"] == str(self.author_1.pk)))
        self.assertEqual(returned_author["firstName"], "Alexa")
        self.assertEqual(returned_author["lastName"], "Danvers")
        self.assertEqual(returned_author["middleName"], "J.")

    def test_interaction_authors_are_org_members_not_permission_group_holders(self) -> None:
        """The picker reads organization membership, not legacy PermissionGroup rows."""
        PermissionGroup.objects.filter(organization=self.author_org).delete()

        query = """
            query {
                interactionAuthors {
                    results { id }
                }
            }
        """

        response = self.execute_graphql(query)
        author_ids = {u["id"] for u in response["data"]["interactionAuthors"]["results"]}
        self.assertIn(str(self.author_1.pk), author_ids)
        self.assertNotIn(str(self.non_author.pk), author_ids)

    def test_interaction_authors_include_members_without_note_add_authority(self) -> None:
        """The picker is a read filter; candidates need membership, not note.add."""
        member = baker.make(User, first_name="Plain", last_name="Member")
        self.author_org.add_user(member)

        response = self.execute_graphql("{ interactionAuthors { results { id } } }")

        author_ids = {u["id"] for u in response["data"]["interactionAuthors"]["results"]}
        self.assertIn(str(member.pk), author_ids)

    def test_interaction_authors_include_members_of_other_caller_orgs(self) -> None:
        """The multi-org list can filter by authors from any organization the caller belongs to."""
        self.outside_org.add_user(self.org_1_case_manager_1)

        response = self.execute_graphql("{ interactionAuthors { results { id } } }")

        author_ids = {u["id"] for u in response["data"]["interactionAuthors"]["results"]}
        self.assertIn(str(self.outsider_author.pk), author_ids)

    @parametrize(
        ("name_search, expected_results_count, expected_authors"),
        [
            ("Maximoff", 1, ["author_2"]),
            ("Pietro Maximoff", 0, None),
            ("Alex", 2, ["author_1", "author_3"]),
        ],
    )
    def test_interaction_authors_filter(
        self,
        name_search: Optional[str],
        expected_results_count: int,
        expected_authors: Optional[list[str]],
    ) -> None:

        query = """
            query ($filters: InteractionAuthorFilter) {
                interactionAuthors (filters: $filters) {
                    totalCount
                    results {
                        id
                    }
                }
            }
        """

        filters: dict[str, Any] = {"search": name_search}

        response = self.execute_graphql(query, variables={"filters": filters})
        self.assertEqual(response["data"]["interactionAuthors"]["totalCount"], expected_results_count)

        if expected_authors:
            authors = response["data"]["interactionAuthors"]["results"]
            author_ids = set([int(u["id"]) for u in authors])
            expected_authors_ids = set([self.authors_map[u].pk for u in expected_authors])
            self.assertEqual(author_ids, expected_authors_ids, f"Not equal, {author_ids, expected_authors_ids}")
        if expected_authors:
            authors = response["data"]["interactionAuthors"]["results"]
            author_ids = set([int(u["id"]) for u in authors])
            expected_authors_ids = set([self.authors_map[u].pk for u in expected_authors])
            self.assertEqual(author_ids, expected_authors_ids, f"Not equal, {author_ids, expected_authors_ids}")
