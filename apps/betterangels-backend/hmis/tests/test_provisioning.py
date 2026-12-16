from typing import Optional
from unittest.mock import Mock, patch

from django.test import TestCase
from model_bakery import baker
from organizations.models import Organization

from accounts.models import OrganizationProfile, PermissionGroup
from accounts.services import (
    create_organization_with_presets,
    get_or_create_user_by_email,
)
from clients.models import ClientProfile
from common.models import Attachment
from hmis.models import HmisUserLink
from hmis.services import (
    CannotProvisionHmisUser,
    _member_template_for,
    ensure_hmis_user,
    organization_for_agency,
)
from notes.groups import CASEWORKER, HMIS_MEMBER
from notes.models import Note, OrganizationService, OrganizationServiceCategory
from notes.seed import (
    DEFAULT_ORG_NAME,
    STANDARD_SERVICE_LABELS,
    STANDARD_SERVICE_SPECS,
    seed_organization_services,
)
from tasks.models import Task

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
        self.assertEqual(link.user.email, "first@example.com")
        self.assertEqual(link.user.first_name, "Test")

        profile = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID)
        self.assertEqual(profile.organization.name, AGENCY_NAME)
        self.assertTrue(profile.organization.users.filter(pk=link.user.pk).exists())

    def test_a_service_seed_failure_does_not_fail_the_login(self) -> None:
        with patch(
            "hmis.services.seed_organization_services_for",
            side_effect=RuntimeError("seed unavailable"),
        ) as seed_mock:
            link = self._login(101, "first@example.com")

        seed_mock.assert_called_once()
        self.assertEqual(link.user.email, "first@example.com")
        self.assertTrue(link.user.organizations_organization.exists())

    def test_a_new_hmis_organization_gets_the_standard_services(self) -> None:
        link = self._login(101, "first@example.com")

        organization = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID).organization

        self.assertEqual(
            OrganizationService.objects.filter(organization=organization).count(),
            len(STANDARD_SERVICE_LABELS),
        )
        self.assertTrue(link.user.organizations_organization.filter(pk=organization.pk).exists())

    def test_seed_hook_repairs_a_standard_service_with_the_wrong_category(self) -> None:
        owner, _ = get_or_create_user_by_email("owner@example.com")
        mapped = create_organization_with_presets(
            name="Stale Catalog Org",
            preset_names=["outreach"],
            owner=owner,
        )
        OrganizationProfile.objects.filter(organization=mapped).update(hmis_agency_id=AGENCY_ID)
        wrong_category = OrganizationServiceCategory.objects.create(
            name="Wrong category",
            organization=mapped,
        )
        label, (expected_category_name, _expected_priority) = next(iter(STANDARD_SERVICE_SPECS.items()))
        service = OrganizationService.objects.create(
            label=label,
            organization=mapped,
            category=wrong_category,
            priority=999,
        )

        seed_organization_services()

        service.refresh_from_db()
        expected_category = OrganizationServiceCategory.objects.get(
            name=expected_category_name,
            organization=mapped,
        )
        self.assertEqual(service.category_id, expected_category.pk)
        # The repair owns category, not the agency's custom ordering.
        self.assertEqual(service.priority, 999)

    def test_seed_hook_backfills_an_existing_hmis_org_without_a_login(self) -> None:
        owner, _ = get_or_create_user_by_email("owner@example.com")
        mapped = create_organization_with_presets(
            name="Existing HMIS Org",
            preset_names=["outreach"],
            owner=owner,
        )
        OrganizationProfile.objects.filter(organization=mapped).update(hmis_agency_id=AGENCY_ID)

        seed_organization_services()

        self.assertEqual(
            OrganizationService.objects.filter(organization=mapped).count(),
            len(STANDARD_SERVICE_LABELS),
        )

    def test_default_org_seeding_is_not_skipped_by_hmis_org_services(self) -> None:
        default_org = Organization.objects.get(name=DEFAULT_ORG_NAME)
        OrganizationService.objects.filter(organization=default_org).delete()

        self._login(101, "first@example.com")
        seed_organization_services()

        self.assertEqual(
            OrganizationService.objects.filter(organization=default_org).count(),
            len(STANDARD_SERVICE_LABELS),
        )

    def test_a_partial_catalog_is_backfilled_without_losing_custom_services(self) -> None:
        owner, _ = get_or_create_user_by_email("owner@example.com")
        mapped = create_organization_with_presets(
            name="Partial Org",
            preset_names=["outreach"],
            owner=owner,
        )
        OrganizationProfile.objects.filter(organization=mapped).update(hmis_agency_id=AGENCY_ID)
        OrganizationService.objects.create(label="Custom service", organization=mapped)

        self._login(101, "first@example.com")

        services = OrganizationService.objects.filter(organization=mapped)
        self.assertEqual(services.count(), len(STANDARD_SERVICE_LABELS) + 1)
        self.assertTrue(services.filter(label="Custom service").exists())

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
        self.assertEqual(
            OrganizationService.objects.filter(organization=mapped).count(),
            len(STANDARD_SERVICE_LABELS),
        )

    def test_a_returning_user_without_an_organization_gains_one(self) -> None:
        # A link that predates organization provisioning: user, no org.
        user, _ = get_or_create_user_by_email("old@example.com")
        HmisUserLink.objects.create(user=user, hmis_user_id=101)
        self.assertFalse(user.organizations_organization.exists())

        link = self._login(101, "old@example.com")

        self.assertEqual(link.user_id, user.pk)
        org = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID).organization
        self.assertTrue(user.organizations_organization.filter(pk=org.pk).exists())

    def test_a_changed_clarity_email_does_not_repoint_the_link(self) -> None:
        first = self._login(101, "before@example.com")
        again = self._login(101, "after@example.com")

        self.assertEqual(again.user_id, first.user_id)
        # The account follows the original email, not the new one.
        self.assertEqual(again.user.email, "before@example.com")

    def test_a_login_without_an_agency_still_links_the_user(self) -> None:
        link = self._login(101, "noagency@example.com", agency_id=None, agency_name="")

        self.assertIsNotNone(link.user)
        # The claim is about this user, so assert on this user: a global "no
        # mapped organizations exist" would also pass if none were created at
        # all, for anyone.
        self.assertFalse(link.user.organizations_organization.exists())

    def test_a_deactivated_user_cannot_come_back_through_clarity(self) -> None:
        link = self._login(101, "gone@example.com")
        type(link.user).objects.filter(pk=link.user_id).update(is_active=False)

        with self.assertRaises(CannotProvisionHmisUser):
            self._login(101, "gone@example.com")

        link.user.refresh_from_db()
        self.assertFalse(link.user.is_active)

    def test_an_hmis_user_is_provisioned_with_the_hmis_member_role(self) -> None:
        self._login(101, "owner@example.com")
        second = self._login(102, "member@example.com")

        organization = OrganizationProfile.objects.get(hmis_agency_id=AGENCY_ID).organization
        granted = set(
            PermissionGroup.objects.filter(organization=organization, user=second.user).values_list(
                "template__name", flat=True
            )
        )

        self.assertEqual(granted, {HMIS_MEMBER.name})

    def test_the_hmis_member_role_cannot_touch_betterangels_notes_or_clients(self) -> None:
        """The leak this role exists to close.

        With the Caseworker template an HMIS user held these permissions and
        could call the BetterAngels notes and clients API.
        """
        granted = set(HMIS_MEMBER.permissions)

        self.assertNotIn(Note.perms.ADD, granted)
        self.assertNotIn(Note.perms.VIEW, granted)
        self.assertNotIn(ClientProfile.perms.ADD, granted)
        self.assertNotIn(ClientProfile.perms.VIEW, granted)

        # Attachment is Clarity's: holding ``view_attachment`` only opened
        # BetterAngels' own documents, which the client list gates on it.
        self.assertNotIn(Attachment.perms.VIEW, granted)

        # What the HMIS screens do write locally still works.
        self.assertIn(Task.perms.ADD, granted)

    def test_the_member_role_follows_the_organization_org_type(self) -> None:
        """Which role an agency's users get is the org type's decision.

        The HMIS org type grants HMIS Member, an organization deliberately left
        on outreach grants Caseworker, and an organization with no registered
        type falls back to the default.
        """

        def template_for(org_types: list[str]) -> str:
            organization = baker.make(Organization)
            OrganizationProfile.objects.create(
                organization=organization,
                org_types=org_types,
            )

            return _member_template_for(organization).name

        self.assertEqual(template_for(["hmis"]), HMIS_MEMBER.name)
        self.assertEqual(template_for(["outreach"]), CASEWORKER.name)

        # An organization carrying a type the registry no longer knows (a
        # renamed or retired type) falls back to the default template. The
        # profile constraint forbids an empty list, so this is the shape that
        # path actually sees.
        stale = Mock()
        stale.profile = Mock(org_types=["retired-type"])

        self.assertEqual(_member_template_for(stale).name, HMIS_MEMBER.name)
