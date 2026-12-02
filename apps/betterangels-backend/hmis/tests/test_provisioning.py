from typing import Optional

from django.test import TestCase

from accounts.models import OrganizationProfile
from accounts.services import (
    create_organization_with_presets,
    get_or_create_user_by_email,
)
from hmis.models import HmisUserLink
from hmis.services import (
    CannotProvisionHmisUser,
    ensure_hmis_user,
    organization_for_agency,
)

AGENCY_ID = 7
AGENCY_NAME = "Agency Seven"


class EnsureHmisUserTestCase(TestCase):
    """Every Clarity login guarantees a user, a link and an organization."""

    def _login(
        self,
        hmis_user_id: int,
        email: str,
        *,
        agency_id: Optional[int] = AGENCY_ID,
        agency_name: str = AGENCY_NAME,
    ) -> HmisUserLink:
        return ensure_hmis_user(
            hmis_user_id=hmis_user_id,
            email=email,
            first_name="Test",
            last_name="User",
            agency_id=agency_id,
            agency_name=agency_name,
        )

    def test_first_login_creates_the_user_the_link_and_the_organization(self) -> None:
        link = self._login(101, "first@example.com")

        self.assertEqual(link.hmis_user_id, 101)
        self.assertEqual(link.hmis_email, "first@example.com")
        self.assertEqual(link.user.email, "first@example.com")
        self.assertEqual(link.user.first_name, "Test")

        profile = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID)
        self.assertEqual(profile.organization.name, AGENCY_NAME)
        self.assertTrue(profile.organization.users.filter(pk=link.user.pk).exists())

    def test_a_second_user_from_the_same_agency_joins_the_existing_organization(self) -> None:
        first = self._login(101, "first@example.com")
        second = self._login(102, "second@example.com")

        self.assertEqual(OrganizationProfile.objects.filter(hmis_agency_id=AGENCY_ID).count(), 1)

        members = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID).organization.users
        self.assertEqual(members.count(), 2)
        self.assertTrue(members.filter(pk__in=[first.user.pk, second.user.pk]).exists())

    def test_an_existing_mapping_is_used_instead_of_creating_another_organization(self) -> None:
        # An organization an admin already pointed at the agency.
        owner, _ = get_or_create_user_by_email("owner@example.com")
        mapped = create_organization_with_presets(
            name="Mapped Org",
            preset_names=["outreach"],
            owner=owner,
        )
        OrganizationProfile.objects.filter(organization=mapped).update(hmis_agency_id=AGENCY_ID)

        self.assertEqual(organization_for_agency(AGENCY_ID), mapped)

        link = self._login(101, "first@example.com")

        self.assertEqual(OrganizationProfile.objects.filter(hmis_agency_id=AGENCY_ID).count(), 1)
        self.assertTrue(mapped.users.filter(pk=link.user.pk).exists())

    def test_a_returning_user_without_an_organization_gains_one(self) -> None:
        # A link that predates organization provisioning: user, no org.
        user, _ = get_or_create_user_by_email("old@example.com")
        HmisUserLink.objects.create(user=user, hmis_user_id=101, hmis_email="old@example.com")
        self.assertFalse(user.organizations_organization.exists())

        link = self._login(101, "old@example.com")

        self.assertEqual(link.user_id, user.pk)
        org = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID).organization
        self.assertTrue(user.organizations_organization.filter(pk=org.pk).exists())

    def test_a_changed_clarity_email_does_not_repoint_the_link(self) -> None:
        first = self._login(101, "before@example.com")
        again = self._login(101, "after@example.com")

        self.assertEqual(again.user_id, first.user_id)
        # The audit snapshot follows Clarity; the account does not.
        self.assertEqual(again.hmis_email, "after@example.com")
        self.assertEqual(again.user.email, "before@example.com")

    def test_a_login_without_an_agency_still_links_the_user(self) -> None:
        link = self._login(101, "noagency@example.com", agency_id=None, agency_name="")

        self.assertIsNotNone(link.user)
        self.assertFalse(OrganizationProfile.objects.filter(hmis_agency_id__isnull=False).exists())

    def test_a_deactivated_user_cannot_come_back_through_clarity(self) -> None:
        link = self._login(101, "gone@example.com")
        type(link.user).objects.filter(pk=link.user_id).update(is_active=False)

        with self.assertRaises(CannotProvisionHmisUser):
            self._login(101, "gone@example.com")

        link.user.refresh_from_db()
        self.assertFalse(link.user.is_active)
