from django.contrib.auth.models import Permission
from model_bakery import baker

from accounts.models import Role, User
from accounts.services import grant_create, role_assign, sync_roles
from common.permissions.utils import PERMISSION_DENIED_MESSAGE
from common.tests.utils import (
    GraphQLBaseTestCase,
    add_legacy_membership,
    make_legacy_only_holder,
    make_permission_group,
)
from notes.groups import CASEWORKER, CASEWORKER_ROLE, DATA_IMPORTER_ROLE
from notes.models import Note, NoteDataImport, NoteImportRecord

IMPORT_NOTE_MUTATION = """
    mutation ($data: ImportNoteInput!) {
        importNote(data: $data) {
            ... on NoteImportRecordType {
                success
                errorMessage
                note { id organization { id } }
            }
            ... on OperationInfo { messages { message } }
        }
    }
"""


class ImportNoteAuthorizationTestCase(GraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()
        sync_roles()

    def _import_input(self, user: User, source_id: str) -> dict:
        job = NoteDataImport.objects.create(imported_by=user, source_file="test.csv")
        return {
            "importJobId": str(job.id),
            "sourceId": source_id,
            "sourceName": "SELAH",
            "rawData": {},
            "organizationId": str(self.org_1.pk),
            "note": {"purpose": "Imported note"},
        }

    def test_import_note_passes_with_note_add_grant_at_target_org(self) -> None:
        user = self.org_1_case_manager_1
        role_assign(user=user, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        user = User.objects.get(pk=user.pk)
        self.graphql_client.force_login(user)

        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(user, "note-1")})

        self.assertIsNone(response.get("errors"))
        result = response["data"]["importNote"]
        self.assertTrue(result["success"])
        record = NoteImportRecord.objects.get(source_id="note-1", source_name="SELAH")
        assert record.note_id is not None
        note = Note.objects.get(id=record.note_id)
        self.assertEqual(note.organization_id, self.org_1.id)
        self.assertEqual(note.purpose, "Imported note")

    def test_import_note_does_not_honor_a_legacy_import_permission(self) -> None:
        """The former import carve-out is inert: a legacy row cannot open the import gate."""
        holder = baker.make(User)
        self.org_1.add_user(holder)
        legacy_group = make_permission_group(organization=self.org_1, template_name=CASEWORKER.name)
        legacy_group.permissions.add(
            Permission.objects.get(content_type__app_label="notes", codename="add_noteimportrecord")
        )
        add_legacy_membership(holder, group=legacy_group)
        grant_create(user=holder, role=Role.objects.get(name=CASEWORKER_ROLE.name), scope_org=self.org_1)
        holder = User.objects.get(pk=holder.pk)
        self.graphql_client.force_login(holder)

        notes_before = Note.objects.count()
        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(holder, "legacy-1")})

        self.assertEqual(
            response["data"]["importNote"]["messages"][0]["message"],
            "You don't have permission to access this app.",
        )
        self.assertFalse(NoteImportRecord.objects.filter(source_id="legacy-1", source_name="SELAH").exists())
        self.assertEqual(Note.objects.count(), notes_before)

    def test_import_note_requires_the_note_add_authority_at_that_org(self) -> None:
        """Import-record permission + legacy group membership do not bypass note ADD."""
        legacy_only = make_legacy_only_holder(
            organization=self.org_1,
            template_name=CASEWORKER.name,
            user=baker.make(User),
        )
        role_assign(user=legacy_only, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        legacy_only = User.objects.get(pk=legacy_only.pk)
        self.graphql_client.force_login(legacy_only)

        notes_before = Note.objects.count()
        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(legacy_only, "note-2")})

        self.assertEqual(
            response["data"]["importNote"]["messages"][0]["message"],
            PERMISSION_DENIED_MESSAGE,
        )
        self.assertFalse(NoteImportRecord.objects.filter(source_id="note-2", source_name="SELAH").exists())
        self.assertEqual(Note.objects.count(), notes_before)

    def test_import_note_grant_only_importer_gets_standard_refusal(self) -> None:
        """A grant-only Data Importer without note ADD still gets the standard refusal."""
        importer = baker.make(User)
        self.org_1.add_user(importer)
        role_assign(user=importer, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        importer = User.objects.get(pk=importer.pk)
        self.graphql_client.force_login(importer)

        notes_before = Note.objects.count()
        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(importer, "note-3")})

        self.assertEqual(
            response["data"]["importNote"]["messages"][0]["message"],
            PERMISSION_DENIED_MESSAGE,
        )
        self.assertFalse(NoteImportRecord.objects.filter(source_id="note-3", source_name="SELAH").exists())
        self.assertEqual(Note.objects.count(), notes_before)

    def test_import_note_requires_note_add_at_the_target_org_not_another_org(self) -> None:
        """Note-add authority at a different org cannot authorize an org_1 import."""
        importer = baker.make(User)
        self.org_1.add_user(importer)
        self.org_2.add_user(importer)
        grant_create(
            user=importer,
            role=Role.objects.get(name=CASEWORKER_ROLE.name),
            scope_org=self.org_2,
        )
        role_assign(user=importer, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        self.graphql_client.force_login(User.objects.get(pk=importer.pk))

        notes_before = Note.objects.count()
        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(importer, "note-4")})

        self.assertEqual(
            response["data"]["importNote"]["messages"][0]["message"],
            PERMISSION_DENIED_MESSAGE,
        )
        self.assertFalse(NoteImportRecord.objects.filter(source_id="note-4", source_name="SELAH").exists())
        self.assertEqual(Note.objects.count(), notes_before)
