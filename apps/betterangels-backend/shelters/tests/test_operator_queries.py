import datetime
from typing import Any, Optional, cast

from django.contrib.auth.models import Permission
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from model_bakery import baker
from unittest_parametrize import ParametrizedTestCase, parametrize

from accounts.models import Role
from accounts.services import role_assign
from accounts.tests.baker_recipes import organization_recipe
from common.tests.utils import GraphQLBaseTestCase
from shelters.enums import (
    DemographicChoices,
    PetChoices,
    ReservationStatusChoices,
    SpecialSituationRestrictionChoices,
    StatusChoices,
)
from shelters.enums import ShelterChoices as ShelterTypeChoices
from shelters.groups import GLOBAL_SHELTER_OPERATOR_ROLE, SHELTER_OPERATOR
from shelters.models import (
    Bed,
    ContactInfo,
    Demographic,
    Pet,
    Reservation,
    Shelter,
    ShelterAvailability,
    ShelterType,
    SpecialSituationRestriction,
)
from shelters.models.shelter import ACTIVE_RESERVATION_STATUSES
from shelters.tests.baker_recipes import shelter_recipe


class OperatorShelterQueryTestCase(GraphQLBaseTestCase):
    OPERATOR_SHELTERS_QUERY = """
        query OperatorShelters($orgIds: [ID!], $offset: Int, $limit: Int) {
            operatorShelters(
                filters: { organizations: $orgIds }
                ordering: [{ createdAt: DESC }]
                pagination: { offset: $offset, limit: $limit }
            ) {
                totalCount
                pageInfo { offset limit }
                results { id name }
            }
        }
    """

    def setUp(self) -> None:
        super().setUp()
        self._add_shelter_view_permission()
        self.shelter = shelter_recipe.make(organization=self.org_1)

    def _add_shelter_view_permission(self) -> None:
        # Grant view_shelter through a Role+Grant (ADR 0001) so the case
        # manager can see shelters.  The legacy PermissionGroup mutation is
        # gone — permission checks read the Role the Grant references.
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)

    def test_operator_shelters_filter_by_organization(self) -> None:
        """Only shelters for the specified organization are returned."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        shelter_2 = shelter_recipe.make(organization=self.org_1)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"orgIds": [str(self.org_1.id)], "offset": 0, "limit": 10},
        )

        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 2)

        returned_ids = {r["id"] for r in payload["results"]}
        self.assertSetEqual(
            returned_ids,
            {str(self.shelter.id), str(shelter_2.id)},
        )

    def test_operator_shelters_org_filter_honors_grant_reach_not_membership(self) -> None:
        """The org *view* is bounded by grant reach, not membership.

        A user with a direct VIEW grant at an org they are not a member of can
        filter to it (delta 3: the filter variable is the org view).  Filtering
        by membership alone would return an empty dashboard for grant-only and
        delegated holders, even though ``visible()``/``switchable_orgs``
        include the org.
        """
        # Direct grant at org_2 — deliberately NO membership (no org_2.add_user).
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_2)
        org_2_shelter = shelter_recipe.make(organization=self.org_2)
        self.graphql_client.force_login(self.org_1_case_manager_1)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"orgIds": [str(self.org_2.id)], "offset": 0, "limit": 10},
        )

        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 1)
        self.assertEqual(payload["results"][0]["id"], str(org_2_shelter.id))

    def test_operator_shelters_returns_all_accessible_orgs_when_no_filter(self) -> None:
        """Without an org filter, returns shelters for all orgs the user belongs to."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        shelter_2 = shelter_recipe.make(organization=self.org_1)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"offset": 0, "limit": 10},
        )

        payload = response["data"]["operatorShelters"]
        # org_1_case_manager_1 belongs to org_1 only
        self.assertEqual(payload["totalCount"], 2)
        returned_ids = {r["id"] for r in payload["results"]}
        self.assertSetEqual(
            returned_ids,
            {str(self.shelter.id), str(shelter_2.id)},
        )

    def test_operator_shelters_excludes_non_member_org(self) -> None:
        """Filtering by an org the user doesn't belong to returns empty results."""
        self.graphql_client.force_login(self.org_1_case_manager_1)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"orgIds": [str(self.org_2.id)], "offset": 0, "limit": 10},
        )

        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 0)
        self.assertEqual(payload["results"], [])

    def test_operator_shelters_multi_org_membership_alone_does_not_extend_reach(self) -> None:
        """Membership in a second org does not surface its shelters without a VIEW grant.

        Reads are reach-scoped (``visible()``) and org-narrowed by the query's
        ``filters`` variable — never by membership alone.
        """
        self.org_2.add_user(self.org_1_case_manager_1)
        self.graphql_client.force_login(self.org_1_case_manager_1)
        shelter_2 = shelter_recipe.make(organization=self.org_1)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"offset": 0, "limit": 10},
        )

        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 2)
        returned_ids = {r["id"] for r in payload["results"]}
        self.assertSetEqual(
            returned_ids,
            {str(self.shelter.id), str(shelter_2.id)},
        )

    def test_operator_shelters_multi_org_user_reach_spans_orgs(self) -> None:
        """A multi-org user with VIEW grants sees both orgs' shelters.

        The org view comes from the query's ``filters.organizations`` variable.
        """
        from accounts.role_manager import OrgRoleManager
        from notes.groups import CASEWORKER

        self.org_2.add_user(self.org_1_case_manager_1)
        OrgRoleManager(self.org_2).add_roles(self.org_1_case_manager_1, CASEWORKER)

        # Grant view_shelter in org_2 via a Role+Grant (ADR 0001).
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_2)

        self.graphql_client.force_login(self.org_1_case_manager_1)
        org_2_shelter = shelter_recipe.make(organization=self.org_2)

        # No filter → all reachable orgs' shelters.
        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"offset": 0, "limit": 10},
        )
        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 2)
        returned_ids = {r["id"] for r in payload["results"]}
        self.assertSetEqual(returned_ids, {str(self.shelter.id), str(org_2_shelter.id)})

        # Org view: the filters variable narrows to org_2.
        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"orgIds": [str(self.org_2.id)], "offset": 0, "limit": 10},
        )
        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 1)
        self.assertEqual(payload["results"][0]["id"], str(org_2_shelter.id))

    def test_operator_shelters_org_filter_narrows_multi_org_reach(self) -> None:
        """``filters.organizations`` narrows a reach-scoped read to one org.

        The user can reach both orgs, but the query variable is the org view:
        filtering org_2 returns only org_2's shelter.
        """
        from accounts.role_manager import OrgRoleManager
        from notes.groups import CASEWORKER

        self.org_2.add_user(self.org_1_case_manager_1)
        OrgRoleManager(self.org_2).add_roles(self.org_1_case_manager_1, CASEWORKER)
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_2)

        self.graphql_client.force_login(self.org_1_case_manager_1)
        org_2_shelter = shelter_recipe.make(organization=self.org_2)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"orgIds": [str(self.org_2.id)], "offset": 0, "limit": 10},
        )

        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 1)
        self.assertEqual(payload["results"][0]["id"], str(org_2_shelter.id))

    def test_operator_shelters_unauthenticated(self) -> None:
        """Unauthenticated requests are rejected."""
        self.graphql_client.logout()

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"offset": 0, "limit": 10},
        )

        self.assertGraphQLUnauthenticated(response)

    def test_operator_shelters_without_permission(self) -> None:
        """Users without shelter view permission get an empty result (fail-closed)."""
        self.graphql_client.force_login(self.non_case_manager_user)

        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_QUERY,
            variables={"offset": 0, "limit": 10},
        )

        self.assertIsNone(response.get("errors"))
        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 0)
        self.assertEqual(payload["results"], [])

    def test_operator_shelters_filter_by_properties(self) -> None:
        """Property filters narrow results through the operator endpoint."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        shelter_2 = shelter_recipe.make(organization=self.org_1)

        pet_cats, _ = Pet.objects.get_or_create(name=PetChoices.CATS)
        self.shelter.pets.set([pet_cats])
        shelter_2.pets.clear()

        query = """
            query OperatorShelters($orgIds: [ID!], $properties: ShelterPropertyInput) {
                operatorShelters(
                    filters: { organizations: $orgIds, properties: $properties }
                ) {
                    totalCount
                    results { id }
                }
            }
        """
        response = self.execute_graphql(
            query,
            variables={
                "orgIds": [str(self.org_1.id)],
                "properties": {"pets": [PetChoices.CATS.name]},
            },
        )

        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 1)
        self.assertEqual(payload["results"][0]["id"], str(self.shelter.id))

    def test_operator_shelters_beds_by_status(self) -> None:
        """Bed counts are returned grouped by status."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        shelter = self.shelter

        baker.make(Bed, shelter=shelter, maintenance_flag=True)
        # Create a bed in turnaround: old last_cleaned with a completed reservation after it
        turnaround_bed = baker.make(
            Bed, shelter=shelter, last_cleaned=datetime.datetime(2020, 1, 1, tzinfo=datetime.timezone.utc)
        )
        baker.make(
            Reservation,
            bed=turnaround_bed,
            status=ReservationStatusChoices.COMPLETED,
            checked_out_at=datetime.datetime.now(datetime.timezone.utc),
        )
        baker.make(Bed, shelter=shelter)
        unavailable_beds = baker.make(Bed, shelter=shelter, _quantity=3)

        for pair in zip(unavailable_beds, ACTIVE_RESERVATION_STATUSES):
            baker.make(Reservation, bed=pair[0], status=pair[1])

        query = """
            query OperatorShelters($orgIds: [ID!]) {
                operatorShelters(filters: { organizations: $orgIds }) {
                    results {
                        id
                        bedCounts {
                            available
                            inTurnaround
                            occupied
                            outOfService
                            reserved
                            total
                        }
                    }
                }
            }
        """
        expected_query_count = 5
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables={"orgIds": [str(self.org_1.id)]})
        results = response["data"]["operatorShelters"]["results"]
        shelter_data = next(r for r in results if r["id"] == str(shelter.id))
        self.assertEqual(
            shelter_data["bedCounts"],
            {"available": 1, "occupied": 1, "reserved": 2, "outOfService": 1, "inTurnaround": 1, "total": 6},
        )

    def test_operator_shelters_beds_by_status_no_beds(self) -> None:
        """Shelter with no beds returns all zeros for beds by status."""
        self.graphql_client.force_login(self.org_1_case_manager_1)

        query = """
            query OperatorShelters($orgIds: [ID!]) {
                operatorShelters(filters: { organizations: $orgIds }) {
                    results {
                        id
                        bedCounts {
                            available
                            inTurnaround
                            occupied
                            outOfService
                            reserved
                            total
                        }
                    }
                }
            }
        """
        expected_query_count = 5
        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(query, variables={"orgIds": [str(self.org_1.id)]})
        results = response["data"]["operatorShelters"]["results"]
        for result in results:
            self.assertEqual(
                result["bedCounts"],
                {"available": 0, "occupied": 0, "reserved": 0, "outOfService": 0, "inTurnaround": 0, "total": 0},
            )

    def test_operator_shelters_order_by_status(self) -> None:
        """operatorShelters orders by lifecycle rank via ``ShelterOrder.status``."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.shelter.status = StatusChoices.APPROVED
        self.shelter.save()
        shelter_recipe.make(organization=self.org_1, name="Pending Shelter", status=StatusChoices.PENDING)
        shelter_recipe.make(organization=self.org_1, name="Draft Shelter", status=StatusChoices.DRAFT)
        shelter_recipe.make(organization=self.org_1, name="Inactive Shelter", status=StatusChoices.INACTIVE)

        query = """
            query OperatorShelters($orgIds: [ID!], $ordering: [ShelterOrder!]! = []) {
                operatorShelters(filters: { organizations: $orgIds }, ordering: $ordering) {
                    results { id status }
                }
            }
        """
        workflow_order = [
            StatusChoices.DRAFT.name,
            StatusChoices.PENDING.name,
            StatusChoices.APPROVED.name,
            StatusChoices.INACTIVE.name,
        ]

        asc_response = self.execute_graphql(
            query,
            variables={"orgIds": [str(self.org_1.id)], "ordering": {"status": "ASC"}},
        )
        self.assertEqual(
            [r["status"] for r in asc_response["data"]["operatorShelters"]["results"]],
            workflow_order,
        )

        desc_response = self.execute_graphql(
            query,
            variables={"orgIds": [str(self.org_1.id)], "ordering": {"status": "DESC"}},
        )
        self.assertEqual(
            [r["status"] for r in desc_response["data"]["operatorShelters"]["results"]],
            list(reversed(workflow_order)),
        )

    def test_operator_shelters_order_by_table_columns(self) -> None:
        """operatorShelters orders by id, totalBeds and updatedAt."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        small = shelter_recipe.make(organization=self.org_1, total_beds=5)
        large = shelter_recipe.make(organization=self.org_1, total_beds=80)
        Shelter.objects.filter(pk=self.shelter.pk).update(total_beds=None)
        now = timezone.now()
        for days_ago, shelter in enumerate([small, self.shelter, large]):
            Shelter.objects.filter(pk=shelter.pk).update(updated_at=now - datetime.timedelta(days=days_ago))

        query = """
            query OperatorShelters($orgIds: [ID!], $ordering: [ShelterOrder!]! = []) {
                operatorShelters(filters: { organizations: $orgIds }, ordering: $ordering) {
                    results { id }
                }
            }
        """
        expectations: list[tuple[dict[str, str], list[Shelter]]] = [
            ({"id": "DESC"}, [large, small, self.shelter]),
            # Shelters without a bed total stay last in both directions.
            ({"totalBeds": "ASC_NULLS_LAST"}, [small, large, self.shelter]),
            ({"totalBeds": "DESC_NULLS_LAST"}, [large, small, self.shelter]),
            ({"updatedAt": "DESC"}, [small, self.shelter, large]),
        ]
        for ordering, expected in expectations:
            with self.subTest(ordering=ordering):
                response = self.execute_graphql(
                    query,
                    variables={"orgIds": [str(self.org_1.id)], "ordering": [ordering]},
                )
                self.assertEqual(
                    [r["id"] for r in response["data"]["operatorShelters"]["results"]],
                    [str(s.id) for s in expected],
                )

    def test_operator_shelters_table_query_count_is_constant(self) -> None:
        """The dashboard table's relations are batched, not fetched per shelter."""
        self.graphql_client.force_login(self.org_1_case_manager_1)
        query = """
            query OperatorShelters {
                operatorShelters(ordering: [{ name: ASC }, { id: ASC }], pagination: { offset: 0, limit: 20 }) {
                    totalCount
                    results {
                        id
                        location { place }
                        spa { id name }
                        demographics { name }
                        referralRequirement { name }
                        shelterPrograms { name }
                        organization { id name }
                    }
                }
            }
        """

        def count_queries() -> int:
            with CaptureQueriesContext(connection) as captured:
                response = self.execute_graphql(query)
            self.assertIsNone(response.get("errors"))
            return len(captured)

        shelter_recipe.make(organization=self.org_1)
        count_queries()  # Warm up per-process caches.
        with_few = count_queries()
        shelter_recipe.make(organization=self.org_1, _quantity=8)

        self.assertEqual(count_queries(), with_few)

    def test_operator_shelters_order_by_bed_count(self) -> None:
        """operatorShelters orders by bed count matching ``bedCounts.total``.

        Zero-bed shelters must sort as 0 (not NULL), so DESC puts them last
        and ASC puts them first.
        """
        self.graphql_client.force_login(self.org_1_case_manager_1)
        # self.shelter has no beds (total 0); give the others distinct counts.
        shelters = [
            shelter_recipe.make(organization=self.org_1, name="Alpha"),
            shelter_recipe.make(organization=self.org_1, name="Beta"),
            shelter_recipe.make(organization=self.org_1, name="Gamma"),
        ]
        baker.make(Bed, shelter=shelters[0], _quantity=5)
        baker.make(Bed, shelter=shelters[1], _quantity=1)
        baker.make(Bed, shelter=shelters[2], _quantity=3)

        query = """
            query OperatorShelters($orgIds: [ID!], $ordering: [ShelterOrder!]! = []) {
                operatorShelters(filters: { organizations: $orgIds }, ordering: $ordering) {
                    results { id bedCounts { total } }
                }
            }
        """
        desc_response = self.execute_graphql(
            query,
            variables={"orgIds": [str(self.org_1.id)], "ordering": {"bedCount": "DESC"}},
        )
        desc_results = desc_response["data"]["operatorShelters"]["results"]
        self.assertEqual(
            [r["id"] for r in desc_results],
            [
                str(shelters[0].id),
                str(shelters[2].id),
                str(shelters[1].id),
                str(self.shelter.id),
            ],
        )
        self.assertEqual(
            [r["bedCounts"]["total"] for r in desc_results],
            [5, 3, 1, 0],
        )

        asc_response = self.execute_graphql(
            query,
            variables={"orgIds": [str(self.org_1.id)], "ordering": {"bedCount": "ASC"}},
        )
        asc_results = asc_response["data"]["operatorShelters"]["results"]
        self.assertEqual(
            [r["id"] for r in asc_results],
            [
                str(self.shelter.id),
                str(shelters[1].id),
                str(shelters[2].id),
                str(shelters[0].id),
            ],
        )
        self.assertEqual(
            [r["bedCounts"]["total"] for r in asc_results],
            [0, 1, 3, 5],
        )

    def test_operator_shelters_order_by_bed_count_with_m2m_filter(self) -> None:
        """bedCount ordering stays correct when an M2M filter would inflate JOINs."""
        from shelters.models import City

        self.graphql_client.force_login(self.org_1_case_manager_1)
        city = City.objects.get_or_create(name="Bed Count Filter City")[0]
        other_city = City.objects.get_or_create(name="Other Bed Count City")[0]
        # Ensure setUp shelter does not match the citiesServed filter.
        self.shelter.cities_served.set([other_city])

        high = shelter_recipe.make(organization=self.org_1, name="High Beds", cities_served=[city])
        mid = shelter_recipe.make(organization=self.org_1, name="Mid Beds", cities_served=[city])
        low = shelter_recipe.make(organization=self.org_1, name="Low Beds", cities_served=[city])
        # Extra M2M rows that would inflate a JOIN-based Count if used for ordering.
        high.cities_served.add(other_city)
        mid.cities_served.add(other_city)
        baker.make(Bed, shelter=high, _quantity=5)
        baker.make(Bed, shelter=mid, _quantity=3)
        baker.make(Bed, shelter=low, _quantity=1)
        # Shelter that matches org but not the citiesServed filter.
        excluded = shelter_recipe.make(organization=self.org_1, name="Excluded", cities_served=[other_city])
        baker.make(Bed, shelter=excluded, _quantity=10)

        query = """
            query OperatorShelters(
                $orgIds: [ID!], $cityIds: [ID!], $ordering: [ShelterOrder!]! = []
            ) {
                operatorShelters(
                    filters: { organizations: $orgIds, citiesServed: $cityIds }
                    ordering: $ordering
                ) {
                    results { id bedCounts { total } }
                }
            }
        """
        response = self.execute_graphql(
            query,
            variables={
                "orgIds": [str(self.org_1.id)],
                "cityIds": [str(city.id)],
                "ordering": {"bedCount": "DESC"},
            },
        )
        results = response["data"]["operatorShelters"]["results"]
        self.assertEqual(
            [r["id"] for r in results],
            [str(high.id), str(mid.id), str(low.id)],
        )
        self.assertEqual([r["bedCounts"]["total"] for r in results], [5, 3, 1])

    def test_operator_shelters_order_by_organization(self) -> None:
        """``ShelterOrder.organization`` sorts by org name ASC and DESC.

        Exercised via the public ``shelters`` query because
        ``operatorShelters`` is scoped to the active org (all rows share
        one organization name).
        """
        org_alpha = organization_recipe.make(name="Alpha Org")
        org_zeta = organization_recipe.make(name="Zeta Org")
        shelter_zeta = baker.make(
            Shelter,
            organization=org_zeta,
            name="Z Shelter",
            status=StatusChoices.APPROVED,
            is_private=False,
        )
        shelter_alpha = baker.make(
            Shelter,
            organization=org_alpha,
            name="A Shelter",
            status=StatusChoices.APPROVED,
            is_private=False,
        )

        query = """
            query ($ordering: [ShelterOrder!]! = []) {
                shelters(ordering: $ordering) {
                    results { id organization { name } }
                }
            }
        """

        asc = self.execute_graphql(
            query,
            variables={"ordering": {"organization": "ASC"}},
        )["data"]["shelters"]["results"]
        asc_ids = [r["id"] for r in asc]
        self.assertLess(asc_ids.index(str(shelter_alpha.id)), asc_ids.index(str(shelter_zeta.id)))

        desc = self.execute_graphql(
            query,
            variables={"ordering": {"organization": "DESC"}},
        )["data"]["shelters"]["results"]
        desc_ids = [r["id"] for r in desc]
        self.assertLess(desc_ids.index(str(shelter_zeta.id)), desc_ids.index(str(shelter_alpha.id)))


class OperatorShelterPropertyFilterTestCase(GraphQLBaseTestCase, ParametrizedTestCase):
    """Tests for the `properties` filter on operatorShelters."""

    OPERATOR_SHELTERS_PROPERTY_QUERY = """
        query OperatorSheltersByProperty(
            $organizationId: ID!
            $properties: ShelterPropertyInput
        ) {
            operatorShelters(
                filters: {
                    organizations: [$organizationId]
                    properties: $properties
                }
                ordering: [{ createdAt: DESC }]
            ) {
                totalCount
                results { id }
            }
        }
    """

    def setUp(self) -> None:
        super().setUp()

        # HasOrgPerm checks org-scoped permissions, not global Django perms.
        # Grant view_shelter via a Role+Grant (ADR 0001).
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)

        self.graphql_client.force_login(self.org_1_case_manager_1)

        # Shelters A & B: SINGLE_MEN, VETERANS, BUILDING, SPA ONE
        for _ in range(2):
            shelter_recipe.make(
                organization=self.org_1,
                demographics=[Demographic.objects.get_or_create(name=DemographicChoices.SINGLE_MEN)[0]],
                special_situation_restrictions=[
                    SpecialSituationRestriction.objects.get_or_create(name=SpecialSituationRestrictionChoices.VETERANS)[
                        0
                    ]
                ],
                shelter_types=[ShelterType.objects.get_or_create(name=ShelterTypeChoices.BUILDING)[0]],
            )
        # Shelter C: FAMILIES, HIV_AIDS, TINY_HOMES, SPA TWO
        shelter_recipe.make(
            organization=self.org_1,
            demographics=[Demographic.objects.get_or_create(name=DemographicChoices.FAMILIES)[0]],
            special_situation_restrictions=[
                SpecialSituationRestriction.objects.get_or_create(name=SpecialSituationRestrictionChoices.HIV_AIDS)[0]
            ],
            shelter_types=[ShelterType.objects.get_or_create(name=ShelterTypeChoices.TINY_HOMES)[0]],
        )

    def _query(self, properties: dict[str, Any]) -> list[dict[Any, Any]]:
        response = self.execute_graphql(
            self.OPERATOR_SHELTERS_PROPERTY_QUERY,
            variables={"organizationId": str(self.org_1.pk), "properties": properties},
        )
        self.assertIsNone(response.get("errors"))
        return cast(list[dict[Any, Any]], response["data"]["operatorShelters"]["results"])

    @parametrize(
        "properties, expected_count",
        [
            ({"demographics": [DemographicChoices.SINGLE_MEN.name]}, 2),
            ({"demographics": [DemographicChoices.FAMILIES.name]}, 1),
            ({"demographics": [DemographicChoices.SINGLE_MEN.name, DemographicChoices.FAMILIES.name]}, 3),
        ],
    )
    def test_demographics_filter(self, properties: dict[str, Any], expected_count: int) -> None:
        self.assertEqual(len(self._query(properties)), expected_count)

    @parametrize(
        "properties, expected_count",
        [
            ({"specialSituationRestrictions": [SpecialSituationRestrictionChoices.VETERANS.name]}, 2),
            ({"specialSituationRestrictions": [SpecialSituationRestrictionChoices.HIV_AIDS.name]}, 1),
        ],
    )
    def test_special_situation_restrictions_filter(self, properties: dict[str, Any], expected_count: int) -> None:
        self.assertEqual(len(self._query(properties)), expected_count)

    @parametrize(
        "properties, expected_count",
        [
            ({"shelterTypes": [ShelterTypeChoices.BUILDING.name]}, 2),
            ({"shelterTypes": [ShelterTypeChoices.TINY_HOMES.name]}, 1),
        ],
    )
    def test_shelter_types_filter(self, properties: dict[str, Any], expected_count: int) -> None:
        self.assertEqual(len(self._query(properties)), expected_count)

    def test_combined_properties_filter(self) -> None:
        results = self._query(
            {
                "demographics": [DemographicChoices.SINGLE_MEN.name],
                "shelterTypes": [ShelterTypeChoices.BUILDING.name],
            }
        )
        self.assertEqual(len(results), 2)


class ShelterOrganizationsTestCase(GraphQLBaseTestCase):
    """Tests for the public shelterOrganizations query."""

    def get_org_fields(self) -> str:
        return """
            id
            name
        """

    def get_shelter_orgs_query(self, fields: Optional[str] = None) -> str:
        return f"""
            query ShelterOrganizations($filters: OrganizationFilter, $ordering: [OrganizationOrder!]) {{
                shelterOrganizations(filters: $filters, ordering: $ordering) {{
                    results {{
                        {fields or self.get_org_fields()}
                    }}
                }}
            }}
    """

    def test_returns_only_shelter_operator_orgs(self) -> None:
        """Returns orgs with a SHELTER_OPERATOR permission group; outreach-only orgs are excluded."""

        shelter_org_a = organization_recipe.make(
            name="Alpha Shelter", preset_names=["shelter"], owner_roles=(SHELTER_OPERATOR,)
        )
        shelter_org_b = organization_recipe.make(
            name="Beta Shelter", preset_names=["shelter"], owner_roles=(SHELTER_OPERATOR,)
        )

        response = self.execute_graphql(self.get_shelter_orgs_query())

        self.assertIsNone(response.get("errors"))
        result_ids = {r["id"] for r in response["data"]["shelterOrganizations"]["results"]}

        # org_1 and org_2 use the outreach preset — no SHELTER_OPERATOR group
        self.assertNotIn(str(self.org_1.id), result_ids)
        self.assertNotIn(str(self.org_2.id), result_ids)

        # Shelter preset orgs must appear
        self.assertIn(str(shelter_org_a.id), result_ids)
        self.assertIn(str(shelter_org_b.id), result_ids)

    def test_returns_shelter_orgs_caller_is_not_member_of(self) -> None:
        """Cross-org enumeration is intentional for anonymous and authenticated callers."""
        other_shelter_org = organization_recipe.make(
            name="Other Shelter Org",
            preset_names=["shelter"],
            owner_roles=(SHELTER_OPERATOR,),
        )

        response = self.execute_graphql(self.get_shelter_orgs_query())

        self.assertIsNone(response.get("errors"))
        result_ids = {r["id"] for r in response["data"]["shelterOrganizations"]["results"]}
        self.assertIn(str(other_shelter_org.id), result_ids)

    def test_results_ordered_by_name(self) -> None:
        """Results are sorted alphabetically by name when ordering is requested."""
        organization_recipe.make(name="Zebra", preset_names=["shelter"], owner_roles=(SHELTER_OPERATOR,))
        organization_recipe.make(name="Alpha", preset_names=["shelter"], owner_roles=(SHELTER_OPERATOR,))
        organization_recipe.make(name="Middle", preset_names=["shelter"], owner_roles=(SHELTER_OPERATOR,))

        response = self.execute_graphql(self.get_shelter_orgs_query(), variables={"ordering": [{"name": "DESC"}]})

        self.assertIsNone(response.get("errors"))
        names = [r["name"] for r in response["data"]["shelterOrganizations"]["results"]]
        self.assertEqual(
            [n for n in names if n in {"Alpha", "Middle", "Zebra"}],
            ["Zebra", "Middle", "Alpha"],
        )

    def test_unauthenticated_is_allowed(self) -> None:
        """Anonymous callers can list shelter organizations."""
        shelter_org = organization_recipe.make(
            name="Public Visible Org",
            preset_names=["shelter"],
            owner_roles=(SHELTER_OPERATOR,),
        )
        self.graphql_client.logout()
        response = self.execute_graphql(self.get_shelter_orgs_query())

        self.assertIsNone(response.get("errors"))
        result_ids = {r["id"] for r in response["data"]["shelterOrganizations"]["results"]}
        self.assertIn(str(shelter_org.id), result_ids)

    def test_user_without_shelter_view_permission_is_allowed(self) -> None:
        """VIEW permission is not required; the endpoint is public."""
        shelter_org = organization_recipe.make(
            name="No View Perm Org",
            preset_names=["shelter"],
            owner_roles=(SHELTER_OPERATOR,),
        )
        self.graphql_client.force_login(self.non_case_manager_user)
        response = self.execute_graphql(self.get_shelter_orgs_query())

        self.assertIsNone(response.get("errors"))
        result_ids = {r["id"] for r in response["data"]["shelterOrganizations"]["results"]}
        self.assertIn(str(shelter_org.id), result_ids)


class OperatorShelterPermissionTestCase(GraphQLBaseTestCase):
    """operatorShelter(s) are gated on Shelter.perms.VIEW.

    Org membership alone is not enough — the caller needs a grant carrying
    ``shelters.view_shelter`` (ADR 0001). Without it the list fails closed
    (empty) and the single-object query reports not-found.
    """

    LIST_QUERY = """
        query OperatorShelters($orgIds: [ID!]) {
            operatorShelters(filters: { organizations: $orgIds }) {
                totalCount
                results { id name }
            }
        }
    """

    SINGLE_QUERY = """
        query OperatorShelter($pk: ID!) {
            operatorShelter(pk: $pk) { id name }
        }
    """

    def setUp(self) -> None:
        super().setUp()
        self.shelter = shelter_recipe.make(organization=self.org_1, name="Permission Gated Shelter")
        # org_1 member with the CASEWORKER role only — no shelter VIEW grant.
        self.graphql_client.force_login(self.org_1_case_manager_1)

    def test_list_without_view_permission_is_empty(self) -> None:
        response = self.execute_graphql(self.LIST_QUERY, {"orgIds": [str(self.org_1.pk)]})

        self.assertIsNone(response.get("errors"))
        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 0)
        self.assertEqual(payload["results"], [])

    def test_list_with_view_permission_returns_shelters(self) -> None:
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)

        response = self.execute_graphql(self.LIST_QUERY, {"orgIds": [str(self.org_1.pk)]})

        self.assertIsNone(response.get("errors"))
        payload = response["data"]["operatorShelters"]
        self.assertEqual(payload["totalCount"], 1)
        self.assertEqual(payload["results"][0]["id"], str(self.shelter.pk))

    def test_single_without_view_permission_is_not_found(self) -> None:
        response = self.execute_graphql(self.SINGLE_QUERY, {"pk": str(self.shelter.pk)})

        self.assertIsNotNone(response.get("errors"))

    def test_single_with_view_permission_returns_shelter(self) -> None:
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)

        response = self.execute_graphql(self.SINGLE_QUERY, {"pk": str(self.shelter.pk)})

        self.assertIsNone(response.get("errors"))
        self.assertEqual(response["data"]["operatorShelter"]["id"], str(self.shelter.pk))


class OperatorShelterAdditionalContactsTestCase(GraphQLBaseTestCase):
    """additionalContacts on operatorShelter is a global-tier (GSO-only) field.

    The field reads the global tier only (``can_globally``): a scoped shelter
    operator — even with a VIEW grant — gets an empty list, while a Global
    Shelter Operator (whose global Role carries the ContactInfo perms) sees it.
    """

    ADDITIONAL_CONTACTS_QUERY = """
        query OperatorShelter($pk: ID!) {
            operatorShelter(pk: $pk) {
                id
                additionalContacts {
                    id
                    contactName
                    contactNumber
                    contactEmail
                    contactTitle
                    isClaimant
                }
            }
        }
    """

    def setUp(self) -> None:
        super().setUp()
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.shelter = shelter_recipe.make(organization=self.org_1)
        ContactInfo.objects.create(
            shelter=self.shelter,
            contact_name="Ada",
            contact_number="2125550100",
            contact_email="ada@example.org",
            contact_title="Director",
            is_claimant=True,
        )

    def _query(self) -> dict:
        return self.execute_graphql(self.ADDITIONAL_CONTACTS_QUERY, {"pk": str(self.shelter.pk)})

    def test_additional_contacts_hidden_for_scoped_operator(self) -> None:
        response = self._query()
        self.assertIsNone(response.get("errors"))
        self.assertEqual(response["data"]["operatorShelter"]["additionalContacts"], [])

    def test_additional_contacts_hidden_for_granted_scoped_contactinfo_role(self) -> None:
        """A scoped role carrying the ContactInfo perms plus a Grant still fails.

        Adversarial on purpose: ``can_anywhere`` would admit this user, so only
        a global-tier check keeps the gate closed (SDB-277).
        """
        self._grant_permission(
            self.org_1_case_manager_1,
            ContactInfo.perms.VIEW,
            self.org_1,
            role_name="Scoped Contact Viewer",
        )

        response = self._query()

        self.assertIsNone(response.get("errors"))
        self.assertEqual(response["data"]["operatorShelter"]["additionalContacts"], [])

    def test_additional_contacts_visible_for_global_shelter_operator(self) -> None:
        role_assign(
            user=self.org_1_case_manager_1,
            role=Role.objects.get(name=GLOBAL_SHELTER_OPERATOR_ROLE.name),
        )

        response = self._query()

        self.assertIsNone(response.get("errors"))
        contacts = response["data"]["operatorShelter"]["additionalContacts"]
        self.assertEqual(len(contacts), 1)
        self.assertEqual(contacts[0]["contactName"], "Ada")
        self.assertEqual(contacts[0]["contactEmail"], "ada@example.org")
        self.assertEqual(contacts[0]["contactTitle"], "Director")
        self.assertTrue(contacts[0]["isClaimant"])


class OperatorShelterAvailabilityTestCase(GraphQLBaseTestCase):
    """``availability`` is exposed on the operator shelter output types.

    The counters live on the shelter's availability row and are readable with the
    shelter itself (``view_shelter``).
    """

    SINGLE_QUERY = """
        query OperatorShelter($pk: ID!) {
            operatorShelter(pk: $pk) {
                id
                availability {
                    nonRestrictedBeds
                    restrictedBeds
                    restrictionNotes
                }
            }
        }
    """

    LIST_QUERY = """
        query OperatorShelters($orgIds: [ID!]) {
            operatorShelters(filters: { organizations: $orgIds }) {
                results {
                    id
                    availability {
                        nonRestrictedBeds
                        restrictedBeds
                    }
                }
            }
        }
    """

    def setUp(self) -> None:
        super().setUp()
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.shelter = shelter_recipe.make(organization=self.org_1)
        ShelterAvailability.objects.filter(shelter=self.shelter).update(
            non_restricted_beds=4,
            restricted_beds=2,
            restriction_notes="Women only",
        )

    def test_single_query_returns_availability(self) -> None:
        response = self.execute_graphql(self.SINGLE_QUERY, {"pk": str(self.shelter.pk)})

        self.assertIsNone(response.get("errors"))
        availability = response["data"]["operatorShelter"]["availability"]
        self.assertEqual(availability["nonRestrictedBeds"], 4)
        self.assertEqual(availability["restrictedBeds"], 2)
        self.assertEqual(availability["restrictionNotes"], "Women only")

    def test_single_query_returns_null_without_a_row(self) -> None:
        ShelterAvailability.objects.filter(shelter=self.shelter).delete()

        response = self.execute_graphql(self.SINGLE_QUERY, {"pk": str(self.shelter.pk)})

        self.assertIsNone(response.get("errors"))
        self.assertIsNone(response["data"]["operatorShelter"]["availability"])

    def test_list_query_returns_availability(self) -> None:
        response = self.execute_graphql(self.LIST_QUERY, {"orgIds": [str(self.org_1.pk)]})

        self.assertIsNone(response.get("errors"))
        results = response["data"]["operatorShelters"]["results"]
        self.assertEqual(len(results), 1)
        availability = results[0]["availability"]
        self.assertEqual(availability["nonRestrictedBeds"], 4)
        self.assertEqual(availability["restrictedBeds"], 2)

    def test_public_shelter_query_does_not_expose_availability(self) -> None:
        """Availability is operator-only; the public shelter type must not carry it."""
        response = self.execute_graphql(
            """
            query Shelter($pk: ID!) {
                shelter(pk: $pk) {
                    id
                    availability {
                        nonRestrictedBeds
                    }
                }
            }
            """,
            {"pk": str(self.shelter.pk)},
        )

        self.assertIsNotNone(response.get("errors"))
        self.assertIn("availability", response["errors"][0]["message"])


class OperatorShelterAvailabilityFilterTestCase(GraphQLBaseTestCase):
    """``hasAvailableBeds`` narrows the operator shelter list.

    The filter moved off ``PublicShelterFilter`` so availability is not probeable
    from the public directory.
    """

    QUERY = """
        query OperatorShelters($orgIds: [ID!], $hasAvailableBeds: Boolean) {
            operatorShelters(
                filters: { organizations: $orgIds, hasAvailableBeds: $hasAvailableBeds }
            ) {
                totalCount
                results { id }
            }
        }
    """

    def setUp(self) -> None:
        super().setUp()
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)
        self.graphql_client.force_login(self.org_1_case_manager_1)

        self.shelter_with_non_restricted = shelter_recipe.make(organization=self.org_1)
        self.shelter_with_restricted = shelter_recipe.make(organization=self.org_1)
        self.shelter_no_available = shelter_recipe.make(organization=self.org_1)
        ShelterAvailability.objects.filter(shelter=self.shelter_with_non_restricted).update(
            non_restricted_beds=5, restricted_beds=0
        )
        ShelterAvailability.objects.filter(shelter=self.shelter_with_restricted).update(
            non_restricted_beds=0, restricted_beds=3
        )
        ShelterAvailability.objects.filter(shelter=self.shelter_no_available).update(
            non_restricted_beds=0, restricted_beds=0
        )

    def _result_ids(self, has_available_beds: Optional[bool]) -> set[str]:
        response = self.execute_graphql(
            self.QUERY,
            variables={
                "orgIds": [str(self.org_1.pk)],
                "hasAvailableBeds": has_available_beds,
            },
        )

        self.assertIsNone(response.get("errors"))
        return {result["id"] for result in response["data"]["operatorShelters"]["results"]}

    def test_true_returns_shelters_with_any_available_beds(self) -> None:
        self.assertSetEqual(
            self._result_ids(True),
            {str(self.shelter_with_non_restricted.pk), str(self.shelter_with_restricted.pk)},
        )

    def test_false_returns_shelters_without_available_beds(self) -> None:
        self.assertSetEqual(self._result_ids(False), {str(self.shelter_no_available.pk)})

    def test_null_returns_every_shelter(self) -> None:
        self.assertSetEqual(
            self._result_ids(None),
            {
                str(self.shelter_with_non_restricted.pk),
                str(self.shelter_with_restricted.pk),
                str(self.shelter_no_available.pk),
            },
        )


class OperatorShelterBAReviewTestCase(GraphQLBaseTestCase, ParametrizedTestCase):
    """The BA review fields are a global-tier (GSO-only) domain (ADR 0001 §2.4).

    A scoped shelter operator — even one holding the BA review perms through a
    Grant — reads ``null``, while a global Role (the Global Shelter Operator, or
    any global Role carrying the perms) sees the values.
    """

    BA_REVIEW_QUERY = """
        query OperatorShelter($pk: ID!) {
            operatorShelter(pk: $pk) {
                id
                overallRating
                subjectiveReview
                declinedBaVisit
            }
        }
    """

    def setUp(self) -> None:
        super().setUp()
        self._grant_permission(self.org_1_case_manager_1, Shelter.perms.VIEW, self.org_1)
        self.graphql_client.force_login(self.org_1_case_manager_1)
        self.shelter = shelter_recipe.make(
            organization=self.org_1,
            overall_rating=4,
            subjective_review="Clean and well run",
            declined_ba_visit=True,
        )

    def _assign_global_role(self, *perms: str) -> None:
        role, _ = Role.objects.get_or_create(name="Global BA Review Editor", defaults={"is_global": True})
        for perm in perms:
            app_label, codename = perm.split(".")
            role.permissions.add(Permission.objects.get(codename=codename, content_type__app_label=app_label))
        self.org_1_case_manager_1.groups.add(role)

    def _review(self) -> dict:
        response = self.execute_graphql(self.BA_REVIEW_QUERY, {"pk": str(self.shelter.pk)})
        self.assertIsNone(response.get("errors"))
        return cast(dict, response["data"]["operatorShelter"])

    def test_ba_review_hidden_for_scoped_operator(self) -> None:
        review = self._review()

        self.assertIsNone(review["overallRating"])
        self.assertIsNone(review["subjectiveReview"])
        self.assertIsNone(review["declinedBaVisit"])

    def test_ba_review_hidden_for_granted_scoped_ba_review_role(self) -> None:
        """A scoped role carrying the BA review perms plus a Grant still fails.

        Adversarial on purpose: ``can_anywhere`` would admit this user, so only
        a global-tier check keeps the gate closed (SDB-277).
        """
        self._grant_permission(
            self.org_1_case_manager_1,
            Shelter.perms.VIEW_BA_REVIEW,
            self.org_1,
            role_name="Scoped BA Reviewer",
        )

        review = self._review()

        self.assertIsNone(review["overallRating"])
        self.assertIsNone(review["subjectiveReview"])
        self.assertIsNone(review["declinedBaVisit"])

    def test_ba_review_visible_for_global_shelter_operator(self) -> None:
        role_assign(
            user=self.org_1_case_manager_1,
            role=Role.objects.get(name=GLOBAL_SHELTER_OPERATOR_ROLE.name),
        )

        review = self._review()

        self.assertEqual(review["overallRating"], 4)
        self.assertEqual(review["subjectiveReview"], "Clean and well run")
        self.assertTrue(review["declinedBaVisit"])

    def test_ba_review_visible_for_global_role_with_change_only(self) -> None:
        """``change`` implies ``view``: an editor must be able to read what it edits."""
        self._assign_global_role(Shelter.perms.CHANGE_BA_REVIEW)

        review = self._review()

        self.assertEqual(review["overallRating"], 4)
        self.assertEqual(review["subjectiveReview"], "Clean and well run")
        self.assertTrue(review["declinedBaVisit"])

    OPERATOR_SHELTERS_BA_REVIEW_QUERY = """
        query OperatorSheltersReviewFields {
            operatorShelters {
                results {
                    id
                    overallRating
                    subjectiveReview
                    declinedBaVisit
                }
            }
        }
    """

    def _make_shelters(self, count: int) -> None:
        for _ in range(count):
            shelter_recipe.make(organization=self.org_1)

    @parametrize(
        "viewer, expected_query_count",
        [
            ("global", 5),
            ("grant", 5),
        ],
    )
    def test_operator_shelters_review_fields_query_count(self, viewer: str, expected_query_count: int) -> None:
        """The review columns ride the parent SELECT instead of one query per row.

        The model hints for a custom resolver come only from its own ``only=``,
        so a list read that omits them defers each column and pays one extra
        ``SELECT`` per row per field. A granted (scoped) viewer pays nothing
        extra either way: the gate returns ``None`` without touching the column.
        """
        if viewer == "global":
            role_assign(
                user=self.org_1_case_manager_1,
                role=Role.objects.get(name=GLOBAL_SHELTER_OPERATOR_ROLE.name),
            )
        self._make_shelters(4)

        with self.assertNumQueriesWithoutCache(expected_query_count):
            response = self.execute_graphql(self.OPERATOR_SHELTERS_BA_REVIEW_QUERY)

        self.assertIsNone(response.get("errors"))
        results = response["data"]["operatorShelters"]["results"]
        self.assertEqual(len(results), 5)
