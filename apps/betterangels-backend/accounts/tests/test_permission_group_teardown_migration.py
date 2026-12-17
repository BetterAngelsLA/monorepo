"""The PermissionGroup teardown migrates role-backed members and deletes all
legacy auth.Group rows.

A ``PermissionGroup`` is a multi-table-inheritance child of ``auth.Group``:
deleting the model alone leaves its parent group, permissions, and user
memberships alive in Django's ``has_perm``.  The migration must first carry
role-backed memberships onto Grants, then remove the parent rows.
"""

from django.contrib.auth.models import Group
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class PermissionGroupTeardownMigrationTestCase(TransactionTestCase):
    migrate_from = ("accounts", "0014_drop_legacy_guardian_tables")
    migrate_to = ("accounts", "0015_delete_permission_group")

    def setUp(self) -> None:
        super().setUp()
        executor = MigrationExecutor(connection)
        executor.migrate([self.migrate_from])
        self.old_apps = executor.loader.project_state([self.migrate_from]).apps

    def tearDown(self) -> None:
        executor = MigrationExecutor(connection)
        executor.migrate([self.migrate_to])
        super().tearDown()

    def test_migrates_role_backed_members_and_deletes_every_legacy_group(self) -> None:
        old_apps = self.old_apps
        Organization = old_apps.get_model("organizations", "Organization")
        PermissionGroup = old_apps.get_model("accounts", "PermissionGroup")
        PermissionGroupTemplate = old_apps.get_model("accounts", "PermissionGroupTemplate")
        Role = old_apps.get_model("accounts", "Role")
        User = old_apps.get_model("accounts", "User")

        organization = Organization.objects.create(name="Legacy Org", slug="legacy-org")
        role, _ = Role.objects.get_or_create(name="Caseworker", defaults={"is_global": False})
        user = User.objects.create(username="legacy-member", email="legacy-member@example.com")
        hand_defined_user = User.objects.create(username="hand-defined", email="hand-defined@example.com")

        template = PermissionGroupTemplate.objects.create(name="Caseworker")
        legacy_group = PermissionGroup.objects.create(
            name="Legacy Caseworker Group",
            organization_id=organization.pk,
            template=template,
        )
        legacy_group.user_set.add(user)

        hand_template = PermissionGroupTemplate.objects.create(name="Weekend Volunteers")
        hand_group = PermissionGroup.objects.create(
            name="Legacy Handmade Group",
            organization_id=organization.pk,
            template=hand_template,
        )
        hand_group.user_set.add(hand_defined_user)

        global_user = User.objects.create(username="legacy-global", email="legacy-global@example.com")
        global_role = Role.objects.create(name="Legacy Global Role", is_global=True)
        global_template = PermissionGroupTemplate.objects.create(name="Legacy Global Role")
        global_group = PermissionGroup.objects.create(
            name="Legacy Global Group",
            organization_id=organization.pk,
            template=global_template,
        )
        global_group.user_set.add(global_user)

        kept_group = Group.objects.create(name="Keep Me")

        executor = MigrationExecutor(connection)
        executor.migrate([self.migrate_to])

        self.assertEqual(Group.objects.filter(pk__in=[legacy_group.pk, hand_group.pk, global_group.pk]).count(), 0)
        self.assertTrue(Group.objects.filter(pk=kept_group.pk).exists())
        self.assertTrue(self._grant_exists(user.pk, role.pk, organization.pk))
        self.assertFalse(Group.objects.filter(user__pk=hand_defined_user.pk).exists())
        # Role is an MTI subclass of auth.Group: global_role.pk is the pk of its
        # auth_group row, so this asserts the global membership moved to that Role.
        self.assertTrue(Group.objects.filter(pk=global_role.pk, user__pk=global_user.pk).exists())

    def test_migration_does_not_delete_a_role_that_shares_the_group_pk(self) -> None:
        old_apps = self.old_apps
        Organization = old_apps.get_model("organizations", "Organization")
        PermissionGroup = old_apps.get_model("accounts", "PermissionGroup")
        PermissionGroupTemplate = old_apps.get_model("accounts", "PermissionGroupTemplate")
        Role = old_apps.get_model("accounts", "Role")
        OldGroup = old_apps.get_model("auth", "Group")

        organization = Organization.objects.create(name="Shared PK Org", slug="shared-pk-org")
        group = OldGroup.objects.create(name="Shared Role")
        role = Role.objects.create(group_ptr=group, name=group.name, is_global=True)
        template = PermissionGroupTemplate.objects.create(name=role.name)
        PermissionGroup.objects.create(
            group_ptr=group,
            name=group.name,
            organization_id=organization.pk,
            template=template,
        )

        executor = MigrationExecutor(connection)
        executor.migrate([self.migrate_to])

        self.assertTrue(Role.objects.filter(pk=role.pk).exists())

    @staticmethod
    def _grant_exists(user_id: int, role_id: int, organization_id: int) -> bool:
        from accounts.models import Grant

        return Grant.objects.filter(
            principal_user_id=user_id,
            role_id=role_id,
            scope_org_id=organization_id,
        ).exists()
