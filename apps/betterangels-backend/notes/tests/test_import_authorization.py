from model_bakery import baker

from accounts.models import Role, User
from accounts.services import grant_create, role_assign, sync_roles
from common.permissions.utils import PERMISSION_DENIED_MESSAGE
from common.tests.utils import GraphQLBaseTestCase, make_grantless_member
from notes.groups import CASEWORKER_ROLE, DATA_IMPORTER_ROLE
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

    def _import_input(self, user: User, source_id: str, *, import_job: NoteDataImport | None = None) -> dict:
        job = import_job or NoteDataImport.objects.create(imported_by=user, source_file="test.csv")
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

    def test_import_note_requires_the_note_add_authority_at_that_org(self) -> None:
        """Import-record permission + membership without a Grant do not bypass note ADD."""
        grantless_member = make_grantless_member(
            organization=self.org_1,
            user=baker.make(User),
        )
        role_assign(user=grantless_member, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        grantless_member = User.objects.get(pk=grantless_member.pk)
        self.graphql_client.force_login(grantless_member)

        notes_before = Note.objects.count()
        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(grantless_member, "note-2")})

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

    def test_import_note_rejects_another_users_import_job(self) -> None:
        importer = self.org_1_case_manager_1
        role_assign(user=importer, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        importer = User.objects.get(pk=importer.pk)
        self.graphql_client.force_login(importer)
        other_users_job = NoteDataImport.objects.create(imported_by=baker.make(User), source_file="test.csv")
        notes_before = Note.objects.count()

        response = self.execute_graphql(
            IMPORT_NOTE_MUTATION,
            {"data": self._import_input(importer, "note-5", import_job=other_users_job)},
        )

        self.assertEqual(
            response["data"]["importNote"]["messages"][0]["message"],
            PERMISSION_DENIED_MESSAGE,
        )
        self.assertFalse(NoteImportRecord.objects.filter(source_id="note-5", source_name="SELAH").exists())
        self.assertEqual(Note.objects.count(), notes_before)

    def test_import_note_duplicate_check_is_scoped_to_the_target_organization(self) -> None:
        importer = self.org_1_case_manager_1
        role_assign(user=importer, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        importer = User.objects.get(pk=importer.pk)
        self.graphql_client.force_login(importer)
        same_importer_job = NoteDataImport.objects.create(imported_by=importer, source_file="test.csv")
        NoteImportRecord.objects.create(
            import_job=same_importer_job,
            source_id="note-5",
            source_name="SELAH",
            note=baker.make(Note, organization=self.org_2),
            raw_data={},
            success=True,
        )

        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(importer, "note-5")})

        self.assertIsNone(response.get("errors"))
        self.assertTrue(response["data"]["importNote"]["success"])
        record = NoteImportRecord.objects.get(source_id="note-5", source_name="SELAH", note__organization=self.org_1)
        assert record.note is not None
        self.assertEqual(record.note.organization_id, self.org_1.pk)

    def test_import_note_rejects_duplicate_in_target_organization(self) -> None:
        importer = self.org_1_case_manager_1
        role_assign(user=importer, role=Role.objects.get(name=DATA_IMPORTER_ROLE.name))
        importer = User.objects.get(pk=importer.pk)
        self.graphql_client.force_login(importer)
        import_job = NoteDataImport.objects.create(imported_by=importer, source_file="test.csv")
        NoteImportRecord.objects.create(
            import_job=import_job,
            source_id="note-5",
            source_name="SELAH",
            note=baker.make(Note, organization=self.org_1),
            raw_data={},
            success=True,
        )
        records_before = NoteImportRecord.objects.count()
        notes_before = Note.objects.count()

        response = self.execute_graphql(IMPORT_NOTE_MUTATION, {"data": self._import_input(importer, "note-5")})

        self.assertIn("has already been imported successfully", response["errors"][0]["message"])
        self.assertEqual(NoteImportRecord.objects.count(), records_before)
        self.assertEqual(Note.objects.count(), notes_before)
