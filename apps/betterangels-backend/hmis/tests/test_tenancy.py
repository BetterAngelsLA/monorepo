from typing import Any, cast

from django.test import TestCase
from model_bakery import baker
from organizations.models import Organization

from accounts.models import OrganizationProfile, User
from hmis.models import HmisNoteLocation
from hmis.tenancy import (
    client_is_linked_to_another_organization,
    hmis_organization,
    hmis_organization_ids,
)


class HmisTenancyTestCase(TestCase):
    def setUp(self) -> None:
        self.user = baker.make(User)
        self.agency_org = baker.make(Organization)
        OrganizationProfile.objects.filter(organization=self.agency_org).update(hmis_agency_id=17)
        self.other_org = baker.make(Organization)

    def _join(self, *organizations: Organization) -> None:
        # The organizations relation is a manager; Django's mypy plugin types the
        # accessor as a queryset, which has no `add`.
        cast(Any, self.user.organizations_organization).add(*organizations)

    def test_ids_are_the_users_organizations(self) -> None:
        self._join(self.agency_org, self.other_org)

        self.assertEqual(
            set(hmis_organization_ids(self.user)),
            {self.agency_org.id, self.other_org.id},
        )

    def test_organization_prefers_the_agency_mirror(self) -> None:
        """A user in several organizations is stamped with the Clarity agency."""
        plain = baker.make(Organization)
        self._join(plain, self.agency_org)

        self.assertEqual(hmis_organization(self.user), self.agency_org)

    def test_organization_falls_back_to_the_first_membership(self) -> None:
        membership = baker.make(Organization)
        self._join(membership)

        self.assertEqual(hmis_organization(self.user), membership)

    def test_organization_raises_without_a_membership(self) -> None:
        with self.assertRaises(ValueError):
            hmis_organization(self.user)

    def test_a_client_we_hold_nothing_about_is_not_claimed(self) -> None:
        self.assertFalse(client_is_linked_to_another_organization(self.user, "client-1"))

    def test_a_link_in_our_own_organization_is_not_foreign(self) -> None:
        self._join(self.other_org)
        baker.make(HmisNoteLocation, client_hmis_id="client-1", organization=self.other_org)

        self.assertFalse(client_is_linked_to_another_organization(self.user, "client-1"))

    def test_a_link_only_in_another_organization_claims_the_client(self) -> None:
        self._join(self.other_org)
        baker.make(HmisNoteLocation, client_hmis_id="client-1", organization=self.agency_org)

        self.assertTrue(client_is_linked_to_another_organization(self.user, "client-1"))

    def test_resolved_ids_are_used_when_given(self) -> None:
        """Callers that already resolved memberships do not hit the relation again."""
        baker.make(HmisNoteLocation, client_hmis_id="client-1", organization=self.agency_org)

        self.assertFalse(client_is_linked_to_another_organization(self.user, "client-1", [self.agency_org.id]))
