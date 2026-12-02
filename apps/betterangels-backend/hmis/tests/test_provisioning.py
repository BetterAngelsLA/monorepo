from django.test import TestCase

from accounts.models import OrganizationProfile
from hmis.models import HmisUserLink
from hmis.services import provision_hmis_user

AGENCY_ID = 7
AGENCY_NAME = "Agency Seven"


class ProvisionHmisUserTestCase(TestCase):
    """A Clarity login provisions everything the user needs to start working."""

    def _provision(self, hmis_user_id: int, email: str, **overrides) -> HmisUserLink:
        kwargs = {
            "hmis_user_id": hmis_user_id,
            "email": email,
            "first_name": "Test",
            "last_name": "User",
            "agency_id": AGENCY_ID,
            "agency_name": AGENCY_NAME,
            **overrides,
        }

        return provision_hmis_user(**kwargs)

    def test_first_login_creates_the_user_the_link_and_the_organization(self) -> None:
        link = self._provision(101, "first@example.com")

        self.assertEqual(link.hmis_user_id, 101)
        self.assertEqual(link.hmis_email, "first@example.com")
        self.assertEqual(link.user.email, "first@example.com")
        self.assertEqual(link.user.first_name, "Test")

        profile = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID)
        self.assertEqual(profile.organization.name, AGENCY_NAME)
        self.assertTrue(profile.organization.users.filter(pk=link.user.pk).exists())

    def test_a_second_user_from_the_same_agency_joins_the_existing_organization(self) -> None:
        first = self._provision(101, "first@example.com")
        second = self._provision(102, "second@example.com")

        # One organization per agency, and both users are in it.
        profile = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID)
        self.assertEqual(OrganizationProfile.objects.filter(hmis_agency_id=AGENCY_ID).count(), 1)

        members = profile.organization.users
        self.assertEqual(members.count(), 2)
        self.assertTrue(members.filter(pk__in=[first.user.pk, second.user.pk]).exists())

    def test_an_existing_account_is_reused_rather_than_duplicated(self) -> None:
        first = self._provision(101, "same@example.com")
        second = self._provision(102, "same@example.com")

        self.assertEqual(first.user_id, second.user_id)
        self.assertEqual(first.user.hmis_links.count(), 2)

    def test_a_login_without_an_agency_still_links_the_user(self) -> None:
        link = self._provision(101, "noagency@example.com", agency_id=None, agency_name="")

        self.assertIsNotNone(link.user)
        # No agency, so no organization is created for one.
        self.assertFalse(OrganizationProfile.objects.filter(hmis_agency_id__isnull=False).exists())

    def test_the_organization_name_follows_the_agency(self) -> None:
        self._provision(101, "first@example.com")
        profile = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID)

        self.assertNotEqual(profile.organization.name, "")
        self.assertEqual(profile.organization.name, AGENCY_NAME)
