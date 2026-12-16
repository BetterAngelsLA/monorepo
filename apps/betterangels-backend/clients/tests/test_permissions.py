from typing import Optional
from unittest.mock import patch

from django.contrib.contenttypes.models import ContentType
from django.core.files.uploadedfile import SimpleUploadedFile
from model_bakery import baker
from unittest_parametrize import parametrize

from clients.enums import ClientDocumentNamespaceEnum, GenderEnum, HmisAgencyEnum, LanguageEnum
from clients.models import (
    ClientContact,
    ClientDocument,
    ClientHouseholdMember,
    ClientProfile,
    HmisProfile,
    SocialMediaProfile,
)
from clients.tests.utils import (
    ClientContactBaseTestCase,
    ClientHouseholdMemberBaseTestCase,
    ClientProfileGraphQLBaseTestCase,
    HmisProfileBaseTestCase,
    SocialMediaProfileBaseTestCase,
)
from common.enums import AttachmentType
from common.models import Attachment
from common.permissions.utils import PERMISSION_DENIED_MESSAGE
from common.services.s3 import PresignedS3UploadBatchResult, PresignedS3UploadResult
from notes.models import Note


class ClientProfilePermissionTestCase(ClientProfileGraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_create_client_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        client_count = ClientProfile.objects.count()
        variables = {
            "firstName": "Firsty",
            "lastName": "Lasty",
            "middleName": "Middly",
            "email": "firsty_lasty@example.com",
            "dateOfBirth": self.date_of_birth,
            "gender": GenderEnum.FEMALE.name,
            "preferredLanguage": LanguageEnum.ENGLISH.name,
        }
        response = self._create_client_profile_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["createClientProfile"]["id"])
            self.assertEqual(client_count + 1, ClientProfile.objects.count())
        else:
            self.assertEqual(client_count, ClientProfile.objects.count())
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)
            else:
                self.assertEqual(len(response["data"]["createClientProfile"]["messages"]), 1)
                self.assertEqual(
                    response["data"]["createClientProfile"]["messages"][0],
                    {
                        "kind": "PERMISSION",
                        "field": "createClientProfile",
                        "message": "You don't have permission to access this app.",
                    },
                )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_update_client_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)
        original_nickname = ClientProfile.objects.get(id=self.client_profile_1["id"]).nickname

        variables = {"id": self.client_profile_1["id"], "nickname": "updated nick"}
        response = self._update_client_profile_fixture(variables)
        updated_nickname = ClientProfile.objects.get(id=self.client_profile_1["id"]).nickname

        if should_succeed:
            self.assertIsNotNone(response["data"]["updateClientProfile"]["id"])
            self.assertNotEqual(original_nickname, updated_nickname)
        else:
            self.assertEqual(original_nickname, updated_nickname)
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)
            else:
                self.assertEqual(len(response["errors"]), 1)
                self.assertIn(
                    response["errors"][0]["message"],
                    {"You don't have permission to access this app."},
                )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Owner should succeed
            ("org_1_case_manager_2", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", True),  # CM in different org should succeed
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_view_client_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        query = """
            query ($id: ID!) {
                clientProfile(pk: $id) {
                    id
                    firstName
                    lastName
                    middleName
                    email
                }
            }
        """
        variables = {"id": self.client_profile_1["id"]}
        response = self.execute_graphql(query, variables)

        if should_succeed:
            self.assertIsNotNone(response["data"])
        else:
            self.assertIsNotNone(response["errors"])
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Owner should succeed
            ("org_1_case_manager_2", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", True),  # CM in different org should succeed
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_delete_client_profile_permission(self, user_label: str, should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        mutation = """
            mutation DeleteClientProfile($id: ID!) {
                deleteClientProfile(data: { id: $id }) {
                    ... on OperationInfo {
                        messages {
                            kind
                            field
                            message
                        }
                    }
                    ... on DeletedObjectType {
                        id
                    }
                }
            }
        """
        variables = {"id": self.client_profile_1["id"]}
        response = self.execute_graphql(mutation, variables)

        if should_succeed:
            self.assertIsNotNone(response["data"])
        else:
            self.assertIsNotNone(response["errors"])

    @parametrize(
        "user_label, expected_client_count",
        [
            ("org_1_case_manager_1", 2),  # Owner should succeed
            ("org_1_case_manager_2", 2),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", 2),  # CM in different org should succeed
            ("non_case_manager_user", 0),  # Non CM should not succeed
            # NOTE: Anon user raising an error may be caused by a strawberry bug.
            # This test may fail and need updating when the bug is fixed.
            (None, None),  # Anonymous user should return error
        ],
    )
    def test_view_client_profiles_permission(
        self, user_label: Optional[str], expected_client_count: Optional[int]
    ) -> None:
        self._handle_user_login(user_label)
        query = """
            query {
                clientProfiles {
                    totalCount
                }
            }
        """
        response = self.execute_graphql(query)

        if expected_client_count is not None:
            self.assertEqual(response["data"]["clientProfiles"]["totalCount"], expected_client_count)
        else:
            self.assertTrue("errors" in response)
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)


class ClientDocumentPermissionTestCase(ClientProfileGraphQLBaseTestCase):
    def setUp(self) -> None:
        super().setUp()
        self._handle_user_login("org_1_case_manager_1")
        self.client_document = self._create_client_document_fixture(
            self.client_profile_1["id"],
            ClientDocumentNamespaceEnum.DRIVERS_LICENSE_FRONT.name,
            "test.txt",
        )
        self.graphql_client.logout()

    def _create_client_document_as_owner(self) -> str:
        self._handle_user_login("org_1_case_manager_1")
        document = self._create_client_document_fixture(
            self.client_profile_1["id"],
            ClientDocumentNamespaceEnum.DRIVERS_LICENSE_FRONT.name,
        )
        document_id: str = document["id"]

        return document_id

    def _create_note_attachment(self) -> Attachment:
        """A Note-owned attachment that shares the Attachment table."""
        note = baker.make(Note, organization=self.org_1)
        return Attachment.objects.create(
            file=SimpleUploadedFile(name="note.txt", content=b"note attachment"),
            attachment_type=AttachmentType.DOCUMENT,
            mime_type="text/plain",
            original_filename="note.txt",
            content_type=ContentType.objects.get_for_model(Note),
            object_id=note.pk,
            uploaded_by=self.org_1_case_manager_1,
            namespace=ClientDocumentNamespaceEnum.OTHER_CLIENT_DOCUMENT.name,
        )

    @parametrize(
        "user_label",
        [
            ("org_1_case_manager_1",),
            ("org_1_case_manager_2",),
        ],
    )
    def test_delete_client_document_returns_the_deleted_document(self, user_label: str) -> None:
        client_document_id = self._create_client_document_as_owner()

        self._handle_user_login(user_label)
        response = self._delete_client_document_fixture(client_document_id)

        self.assertEqual(
            response["data"]["deleteClientDocument"],
            {"__typename": "ClientDocumentType", "id": client_document_id},
        )
        self.assertFalse(Attachment.objects.filter(id=client_document_id).exists())

    @parametrize(
        "user_label",
        [
            ("org_2_case_manager_1",),
            ("non_case_manager_user",),
        ],
    )
    def test_delete_client_document_denied_keeps_the_document(self, user_label: str) -> None:
        client_document_id = self._create_client_document_as_owner()

        self._handle_user_login(user_label)
        response = self._delete_client_document_fixture(client_document_id)

        self.assertGraphQLOperationInfo(
            response,
            "deleteClientDocument",
            "You do not have permission to delete this document.",
            kind="PERMISSION",
            exact=True,
        )
        self.assertTrue(Attachment.objects.filter(id=client_document_id).exists())

    def test_delete_client_document_anonymous_is_unauthenticated(self) -> None:
        client_document_id = self._create_client_document_as_owner()

        self._handle_user_login(None)
        response = self._delete_client_document_fixture(client_document_id)

        self.assertGraphQLUnauthenticated(response)
        self.assertTrue(Attachment.objects.filter(id=client_document_id).exists())

    def test_delete_client_document_refuses_a_note_attachment(self) -> None:
        """Note attachments share the table but are not client documents."""
        note_attachment = self._create_note_attachment()
        self.assertFalse(ClientDocument.objects.filter(pk=note_attachment.pk).exists())

        self._handle_user_login("org_1_case_manager_1")
        response = self._delete_client_document_fixture(str(note_attachment.pk))

        self.assertGraphQLOperationInfo(
            response,
            "deleteClientDocument",
            "You do not have permission to delete this document.",
            kind="PERMISSION",
            exact=True,
        )
        self.assertTrue(Attachment.objects.filter(id=note_attachment.pk).exists())

    def test_update_client_document_refuses_a_note_attachment(self) -> None:
        note_attachment = self._create_note_attachment()

        self._handle_user_login("org_1_case_manager_1")
        response = self._update_client_document_fixture(
            {"id": str(note_attachment.pk), "originalFilename": "renamed.txt"}
        )

        self.assertGraphQLOperationInfo(
            response,
            "updateClientDocument",
            PERMISSION_DENIED_MESSAGE,
            kind="PERMISSION",
            exact=True,
        )
        note_attachment.refresh_from_db()
        self.assertEqual(note_attachment.original_filename, "note.txt")

    def test_client_document_query_refuses_a_note_attachment(self) -> None:
        note_attachment = self._create_note_attachment()

        self._handle_user_login("org_1_case_manager_1")
        response = self.execute_graphql(
            "query ($id: ID!) { clientDocument(pk: $id) { id originalFilename } }",
            {"id": str(note_attachment.pk)},
        )

        self.assertGraphQLError(
            response,
            "ClientDocument matching query does not exist.",
            exact=True,
        )
        self.assertIsNone(response.get("data"))
        self.assertEqual(response["errors"][0]["path"], ["clientDocument"])

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Creator should succeed
            ("org_1_case_manager_2", True),  # Other CM in the same org should succeed
            ("org_2_case_manager_1", True),  # CM in a different org should succeed
            ("non_case_manager_user", False),  # Non-CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_view_client_document_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)
        query = """
            query ($id: ID!) {
                clientDocument(pk: $id) {
                    id
                }
            }
        """
        variables = {"id": self.client_profile_1_document_1["id"]}
        response = self.execute_graphql(query, variables)

        if should_succeed:
            self.assertTrue(
                "id" in response["data"]["clientDocument"],
                "Should return the attachment.",
            )
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertTrue(
                "errors" in response,
                "Should not have access to view the client document.",
            )

    @parametrize(
        "user_label, expected_document_count",
        [
            ("org_1_case_manager_1", 5),  # Creator should succeed
            ("org_1_case_manager_2", 5),  # Other CM in the same org should succeed
            ("org_2_case_manager_1", 5),  # CM in a different org should succeed
            ("non_case_manager_user", 0),  # Non-CM user should not succeed
            # NOTE: Anon user raising an error may be caused by a strawberry bug.
            # This test may fail and need updating when the bug is fixed.
            (None, None),  # Anonymous user should return error
        ],
    )
    def test_view_client_documents_permission(
        self, user_label: Optional[str], expected_document_count: Optional[int]
    ) -> None:
        self._handle_user_login(user_label)

        query = """
            query ($clientId: String!){
                clientDocuments(clientId: $clientId) {
                    totalCount
                }
            }
        """
        variables = {"clientId": str(self.client_profile_1["id"])}
        response = self.execute_graphql(query, variables)

        if expected_document_count is not None:
            self.assertEqual(response["data"]["clientDocuments"]["totalCount"], expected_document_count)
        else:
            self.assertTrue("errors" in response)
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Owner should succeed
            ("org_1_case_manager_2", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", False),  # CM in different org should not succeed
            ("non_case_manager_user", False),  # Non-CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_update_client_document_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)
        variables = {
            "id": self.client_document["id"],
            "originalFilename": "Updated name.txt",
        }
        response = self._update_client_document_fixture(variables)

        if should_succeed:
            document = Attachment.objects.get(id=self.client_document["id"])
            self.assertIsNotNone(response["data"]["updateClientDocument"]["id"])
            self.assertEqual(document.original_filename, "Updated name.txt")
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["updateClientDocument"]["messages"]), 1)
            self.assertEqual(
                response["data"]["updateClientDocument"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": None,
                    "message": PERMISSION_DENIED_MESSAGE,
                },
            )

    @parametrize(
        "user_label, org_label, should_succeed",
        [
            ("org_1_case_manager_1", "org_1", True),  # Owner should succeed
            ("org_1_case_manager_2", "org_1", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", "org_2", True),  # CM in different org should succeed
            ("non_case_manager_user", "org_1", False),  # Non-CM user should not succeed
            (None, "org_1", False),  # Anonymous user should not succeed
        ],
    )
    def test_generate_client_document_uploads_permission(
        self, user_label: Optional[str], org_label: str, should_succeed: bool
    ) -> None:
        organization = getattr(self, org_label)
        self._handle_user_login(user_label)
        with (
            patch(
                "common.services.file_upload.generate_s3_presigned_upload_urls",
                return_value=PresignedS3UploadBatchResult(
                    uploads=[
                        PresignedS3UploadResult(
                            ref_id="ref-1",
                            key="media/attachments/test.pdf",
                            url="https://s3.example.com/upload",
                            fields={"Policy": "test"},
                        )
                    ]
                ),
            ),
            patch("common.services.file_upload.create_upload_token", return_value="mock-token"),
        ):
            response = self._generate_client_document_uploads_fixture(
                self.client_profile_1["id"],
                organization.pk,
                [{"refId": "ref-1", "filename": "test.pdf", "contentType": "application/pdf"}],
            )

        if user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            uploads = response.get("data", {}).get("generateClientDocumentUploads", {}).get("uploads")
            if should_succeed:
                self.assertIsNotNone(uploads)
            else:
                self.assertIsNone(uploads)

    @parametrize(
        "user_label, org_label, should_succeed",
        [
            ("org_1_case_manager_1", "org_1", True),  # Owner should succeed
            ("org_1_case_manager_2", "org_1", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", "org_2", True),  # CM in different org should succeed
            ("non_case_manager_user", "org_1", False),  # Non-CM user should not succeed
            (None, "org_1", False),  # Anonymous user should not succeed
        ],
    )
    def test_resolve_client_document_uploads_permission(
        self, user_label: Optional[str], org_label: str, should_succeed: bool
    ) -> None:
        organization = getattr(self, org_label)
        self._handle_user_login(user_label)
        with (
            patch("common.services.file_upload.validate_upload_token", return_value=True),
            patch("common.services.file_upload.s3_key_exists", return_value=True),
            patch(
                "common.services.file_upload.strip_storage_location",
                side_effect=lambda key: key.removeprefix("media/"),
            ),
        ):
            response = self._resolve_client_document_uploads_fixture(
                self.client_profile_1["id"],
                organization.pk,
                [
                    {
                        "presignedKey": "media/attachments/test.pdf",
                        "uploadToken": "mock-token",
                        "filename": "test.pdf",
                        "contentType": "application/pdf",
                        "namespace": ClientDocumentNamespaceEnum.OTHER_CLIENT_DOCUMENT.name,
                    }
                ],
            )

        if user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            documents = response.get("data", {}).get("resolveClientDocumentUploads", {}).get("documents")
            if should_succeed:
                self.assertIsNotNone(documents)
            else:
                self.assertIsNone(documents)

    def test_upload_mutations_require_authority_in_the_named_organization(self) -> None:
        """Naming an org is not a request to act for it without its ADD grant."""
        self._handle_user_login("org_2_case_manager_1")
        with (
            patch("common.services.file_upload.validate_upload_token", return_value=True),
            patch("common.services.file_upload.s3_key_exists", return_value=True),
            patch(
                "common.services.file_upload.strip_storage_location",
                side_effect=lambda key: key.removeprefix("media/"),
            ),
        ):
            generated = self._generate_client_document_uploads_fixture(
                self.client_profile_1["id"],
                self.org_1.pk,
                [{"refId": "ref-1", "filename": "test.pdf", "contentType": "application/pdf"}],
            )
            resolved = self._resolve_client_document_uploads_fixture(
                self.client_profile_1["id"],
                self.org_1.pk,
                [
                    {
                        "presignedKey": "media/attachments/test.pdf",
                        "uploadToken": "mock-token",
                        "filename": "test.pdf",
                        "contentType": "application/pdf",
                        "namespace": ClientDocumentNamespaceEnum.OTHER_CLIENT_DOCUMENT.name,
                    }
                ],
            )

        for response, field_name in (
            (generated, "generateClientDocumentUploads"),
            (resolved, "resolveClientDocumentUploads"),
        ):
            self.assertGraphQLOperationInfo(
                response,
                field_name,
                PERMISSION_DENIED_MESSAGE,
                kind="PERMISSION",
                exact=True,
            )

    def test_resolve_records_the_named_organization(self) -> None:
        """The payload names the upload org; it wins over any legacy group.

        A caller in both orgs can resolve the legacy caseworker group at either
        org, but the explicit organizationId is the write anchor.  The guardian
        rows that used to name it are gone; the grant predicate reads
        ``upload_org`` instead.
        """
        from django.contrib.contenttypes.models import ContentType

        from accounts.role_manager import OrgRoleManager
        from notes.groups import CASEWORKER

        # A caller in both orgs, so legacy group resolution would have a choice.
        self.org_1.add_user(self.org_2_case_manager_1)
        OrgRoleManager(self.org_1).add_roles(self.org_2_case_manager_1, CASEWORKER)

        self._handle_user_login("org_2_case_manager_1")
        with (
            patch("common.services.file_upload.validate_upload_token", return_value=True),
            patch("common.services.file_upload.s3_key_exists", return_value=True),
            patch(
                "common.services.file_upload.strip_storage_location",
                side_effect=lambda key: key.removeprefix("media/"),
            ),
        ):
            response = self._resolve_client_document_uploads_fixture(
                self.client_profile_1["id"],
                self.org_2.pk,
                [
                    {
                        "presignedKey": "media/attachments/test.pdf",
                        "uploadToken": "mock-token",
                        "filename": "test.pdf",
                        "contentType": "application/pdf",
                        "namespace": ClientDocumentNamespaceEnum.OTHER_CLIENT_DOCUMENT.name,
                    }
                ],
            )

        document_id = response["data"]["resolveClientDocumentUploads"]["documents"][0]["id"]
        document = Attachment.objects.get(id=document_id)
        self.assertEqual(document.upload_org_id, self.org_2.pk)
        # sanity: the row really is a client document, not a note attachment
        self.assertEqual(document.content_type, ContentType.objects.get_for_model(ClientProfile))

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Owner should succeed
            ("org_1_case_manager_2", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", True),  # CM in different org should succeed
            ("non_case_manager_user", False),  # Non-CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_generate_client_profile_photo_upload_permission(
        self, user_label: Optional[str], should_succeed: bool
    ) -> None:
        self._handle_user_login(user_label)
        with (
            patch(
                "common.services.file_upload.generate_s3_presigned_upload_urls",
                return_value=PresignedS3UploadBatchResult(
                    uploads=[
                        PresignedS3UploadResult(
                            ref_id="ref-photo",
                            key="media/client_profile_photos/test.jpg",
                            url="https://s3.example.com/upload",
                            fields={"Policy": "test"},
                        )
                    ]
                ),
            ),
            patch("common.services.file_upload.create_upload_token", return_value="mock-token"),
        ):
            response = self._generate_client_profile_photo_upload_fixture(
                client_profile_id=self.client_profile_1["id"],
                ref_id="ref-photo",
                filename="test.jpg",
                content_type="image/jpeg",
            )

        if user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            presigned_key = response.get("data", {}).get("generateClientProfilePhotoUpload", {}).get("presignedKey")
            if should_succeed:
                self.assertIsNotNone(presigned_key)
            else:
                self.assertIsNone(presigned_key)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Owner should succeed
            ("org_1_case_manager_2", True),  # Other CM in owner's org should succeed
            ("org_2_case_manager_1", True),  # CM in different org should succeed
            ("non_case_manager_user", False),  # Non-CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_resolve_client_profile_photo_upload_permission(
        self, user_label: Optional[str], should_succeed: bool
    ) -> None:
        self._handle_user_login(user_label)
        with (
            patch("common.services.file_upload.validate_upload_token", return_value=True),
            patch("common.services.file_upload.s3_key_exists", return_value=True),
        ):
            response = self._resolve_client_profile_photo_upload_fixture(
                client_profile_id=self.client_profile_1["id"],
                presigned_key="media/client_profile_photos/test.jpg",
                upload_token="mock-token",
            )

        if user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            profile_id = response.get("data", {}).get("resolveClientProfilePhotoUpload", {}).get("id")
            if should_succeed:
                self.assertIsNotNone(profile_id)
            else:
                self.assertIsNone(profile_id)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),
            (None, False),
        ],
    )
    def test_delete_client_profile_photo_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)
        response = self._delete_client_profile_photo_fixture(
            client_profile_id=self.client_profile_1["id"],
        )

        if user_label is None:
            self.assertGraphQLUnauthenticated(response)
            return

        result = response.get("data", {}) or {}
        self.assertEqual(
            "deleteClientProfilePhoto" in result and "id" in (result.get("deleteClientProfilePhoto") or {}),
            should_succeed,
        )


class ClientContactPermissionTestCase(ClientContactBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_view_client_contact_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        query = """
            query ($id: ID!) {
                clientContact(pk: $id) {
                    id
                }
            }
        """
        variables = {"id": self.client_contact_1["id"]}
        response = self.execute_graphql(query, variables)

        if should_succeed:
            self.assertEqual(response["data"]["clientContact"]["id"], self.client_contact_1["id"])
        else:
            self.assertIsNotNone(response["errors"])
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, expected_profile_count",
        [
            ("org_1_case_manager_1", 2),
            ("org_1_case_manager_2", 2),
            ("org_2_case_manager_1", 2),
            ("non_case_manager_user", 0),  # Non CM should not succeed
            # NOTE: Anon user raising an error may be caused by a strawberry bug.
            # This test may fail and need updating when the bug is fixed.
            (None, None),  # Anonymous user should return error
        ],
    )
    def test_view_client_contacts_permission(
        self, user_label: Optional[str], expected_profile_count: int | None
    ) -> None:
        self._handle_user_login(user_label)
        query = """
            query {
                clientContacts {
                    totalCount
                }
            }
        """
        response = self.execute_graphql(query)

        if expected_profile_count is not None:
            self.assertEqual(response["data"]["clientContacts"]["totalCount"], expected_profile_count)
        else:
            self.assertTrue("errors" in response)
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Case manager should succeed
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_create_client_contact_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        client_contact_count = ClientContact.objects.count()
        variables = {
            "name": "Buddy Guy",
            "clientProfile": self.client_profile["id"],
        }
        response = self._create_client_contact_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["createClientContact"]["id"])
            self.assertEqual(client_contact_count + 1, ClientContact.objects.count())
        else:
            self.assertEqual(client_contact_count, ClientContact.objects.count())
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)
            else:
                self.assertEqual(len(response["data"]["createClientContact"]["messages"]), 1)
                self.assertEqual(
                    response["data"]["createClientContact"]["messages"][0],
                    {
                        "kind": "PERMISSION",
                        "field": "createClientContact",
                        "message": "You don't have permission to access this app.",
                    },
                )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_update_client_contact_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        variables = {
            "id": self.client_contact_1["id"],
            "name": "John Joe",
        }
        response = self._update_client_contact_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["updateClientContact"]["id"])
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["updateClientContact"]["messages"]), 1)
            self.assertEqual(
                response["data"]["updateClientContact"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": "updateClientContact",
                    "message": "You don't have permission to access this app.",
                },
            )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_delete_client_contact_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        variables = {"object": "ClientContact", "object_id": self.client_contact_1["id"]}
        response = self._delete_fixture(**variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["deleteClientContact"]["id"])
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["deleteClientContact"]["messages"]), 1)
            self.assertEqual(
                response["data"]["deleteClientContact"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": "deleteClientContact",
                    "message": "You don't have permission to access this app.",
                },
            )


class ClientHouseholdMemberPermissionTestCase(ClientHouseholdMemberBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_view_client_household_member_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        query = """
            query ($id: ID!) {
                clientHouseholdMember(pk: $id) {
                    id
                }
            }
        """
        variables = {"id": self.client_household_member_1["id"]}
        response = self.execute_graphql(query, variables)

        if should_succeed:
            self.assertEqual(response["data"]["clientHouseholdMember"]["id"], self.client_household_member_1["id"])
        else:
            self.assertIsNotNone(response["errors"])
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, expected_profile_count",
        [
            ("org_1_case_manager_1", 2),
            ("org_1_case_manager_2", 2),
            ("org_2_case_manager_1", 2),
            ("non_case_manager_user", 0),  # Non CM should not succeed
            # NOTE: Anon user raising an error may be caused by a strawberry bug.
            # This test may fail and need updating when the bug is fixed.
            (None, None),  # Anonymous user should return error
        ],
    )
    def test_view_client_household_members_permission(
        self, user_label: Optional[str], expected_profile_count: int | None
    ) -> None:
        self._handle_user_login(user_label)
        query = """
            query {
                clientHouseholdMembers {
                    totalCount
                }
            }
        """
        response = self.execute_graphql(query)

        if expected_profile_count is not None:
            self.assertEqual(response["data"]["clientHouseholdMembers"]["totalCount"], expected_profile_count)
        else:
            self.assertTrue("errors" in response)
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Case manager should succeed
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_create_client_household_member_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        client_household_member_count = ClientHouseholdMember.objects.count()
        variables = {
            "name": "Buddy Guy",
            "clientProfile": self.client_profile["id"],
        }
        response = self._create_client_household_member_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["createClientHouseholdMember"]["id"])
            self.assertEqual(client_household_member_count + 1, ClientHouseholdMember.objects.count())
        else:
            self.assertEqual(client_household_member_count, ClientHouseholdMember.objects.count())
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)
            else:
                self.assertEqual(len(response["data"]["createClientHouseholdMember"]["messages"]), 1)
                self.assertEqual(
                    response["data"]["createClientHouseholdMember"]["messages"][0],
                    {
                        "kind": "PERMISSION",
                        "field": "createClientHouseholdMember",
                        "message": "You don't have permission to access this app.",
                    },
                )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_update_client_household_member_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        variables = {
            "id": self.client_household_member_1["id"],
            "name": "John Joe",
        }
        response = self._update_client_household_member_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["updateClientHouseholdMember"]["id"])
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["updateClientHouseholdMember"]["messages"]), 1)
            self.assertEqual(
                response["data"]["updateClientHouseholdMember"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": "updateClientHouseholdMember",
                    "message": "You don't have permission to access this app.",
                },
            )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_delete_client_household_member_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        variables = {"object": "ClientHouseholdMember", "object_id": self.client_household_member_1["id"]}
        response = self._delete_fixture(**variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["deleteClientHouseholdMember"]["id"])
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["deleteClientHouseholdMember"]["messages"]), 1)
            self.assertEqual(
                response["data"]["deleteClientHouseholdMember"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": "deleteClientHouseholdMember",
                    "message": "You don't have permission to access this app.",
                },
            )


class HmisProfilePermissionTestCase(HmisProfileBaseTestCase):
    def setUp(self) -> None:
        super().setUp()

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM user should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_view_hmis_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        query = """
            query ($id: ID!) {
                hmisProfile(pk: $id) {
                    id
                }
            }
        """
        variables = {"id": self.hmis_profile_1["id"]}
        response = self.execute_graphql(query, variables)

        if should_succeed:
            self.assertEqual(response["data"]["hmisProfile"]["id"], self.hmis_profile_1["id"])
        else:
            self.assertIsNotNone(response["errors"])
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, expected_profile_count",
        [
            ("org_1_case_manager_1", 2),
            ("org_1_case_manager_2", 2),
            ("org_2_case_manager_1", 2),
            ("non_case_manager_user", 0),  # Non CM should not succeed
            # NOTE: Anon user raising an error may be caused by a strawberry bug.
            # This test may fail and need updating when the bug is fixed.
            (None, None),  # Anonymous user should return error
        ],
    )
    def test_view_hmis_profiles_permission(self, user_label: Optional[str], expected_profile_count: int | None) -> None:
        self._handle_user_login(user_label)
        query = """
            query {
                hmisProfiles {
                    totalCount
                }
            }
        """
        response = self.execute_graphql(query)

        if expected_profile_count is not None:
            self.assertEqual(response["data"]["hmisProfiles"]["totalCount"], expected_profile_count)
        else:
            self.assertTrue("errors" in response)
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),  # Case manager should succeed
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_create_hmis_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        hmis_profile_count = HmisProfile.objects.count()
        variables = {
            "hmisId": "permission test",
            "agency": HmisAgencyEnum.LAHSA.name,
            "clientProfile": self.client_profile["id"],
        }
        response = self._create_hmis_profile_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["createHmisProfile"]["id"])
            self.assertEqual(hmis_profile_count + 1, HmisProfile.objects.count())
        else:
            self.assertEqual(hmis_profile_count, HmisProfile.objects.count())
            if user_label is None:
                self.assertGraphQLUnauthenticated(response)
            else:
                self.assertEqual(len(response["data"]["createHmisProfile"]["messages"]), 1)
                self.assertEqual(
                    response["data"]["createHmisProfile"]["messages"][0],
                    {
                        "kind": "PERMISSION",
                        "field": "createHmisProfile",
                        "message": "You don't have permission to access this app.",
                    },
                )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_update_hmis_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        variables = {
            "id": self.hmis_profile_1["id"],
            "hmisId": "update",
            "agency": HmisAgencyEnum.LAHSA.name,
        }
        response = self._update_hmis_profile_fixture(variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["updateHmisProfile"]["id"])
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["updateHmisProfile"]["messages"]), 1)
            self.assertEqual(
                response["data"]["updateHmisProfile"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": "updateHmisProfile",
                    "message": "You don't have permission to access this app.",
                },
            )

    @parametrize(
        "user_label, should_succeed",
        [
            ("org_1_case_manager_1", True),
            ("org_1_case_manager_2", True),
            ("org_2_case_manager_1", True),
            ("non_case_manager_user", False),  # Non CM should not succeed
            (None, False),  # Anonymous user should not succeed
        ],
    )
    def test_delete_hmis_profile_permission(self, user_label: Optional[str], should_succeed: bool) -> None:
        self._handle_user_login(user_label)

        variables = {"object": "HmisProfile", "object_id": self.hmis_profile_1["id"]}
        response = self._delete_fixture(**variables)

        if should_succeed:
            self.assertIsNotNone(response["data"]["deleteHmisProfile"]["id"])
        elif user_label is None:
            self.assertGraphQLUnauthenticated(response)
        else:
            self.assertEqual(len(response["data"]["deleteHmisProfile"]["messages"]), 1)
            self.assertEqual(
                response["data"]["deleteHmisProfile"]["messages"][0],
                {
                    "kind": "PERMISSION",
                    "field": "deleteHmisProfile",
                    "message": "You don't have permission to access this app.",
                },
            )


class SocialMediaProfilePermissionTestCase(SocialMediaProfileBaseTestCase):
    @parametrize(
        "user_label",
        [
            ("org_1_case_manager_1",),
            ("org_1_case_manager_2",),
            ("org_2_case_manager_1",),
        ],
    )
    def test_delete_social_media_profile_returns_the_deleted_profile(self, user_label: str) -> None:
        self._handle_user_login(user_label)
        profile_id = self.social_media_profile_1["id"]

        response = self._delete_fixture(object="SocialMediaProfile", object_id=profile_id)

        self.assertEqual(response["data"]["deleteSocialMediaProfile"], {"id": profile_id})
        self.assertFalse(SocialMediaProfile.objects.filter(id=profile_id).exists())

    def test_delete_social_media_profile_denied_keeps_the_profile(self) -> None:
        self._handle_user_login("non_case_manager_user")
        profile_id = self.social_media_profile_1["id"]

        response = self._delete_fixture(object="SocialMediaProfile", object_id=profile_id)

        self.assertGraphQLOperationInfo(
            response,
            "deleteSocialMediaProfile",
            "You don't have permission to access this app.",
            kind="PERMISSION",
            exact=True,
        )
        self.assertTrue(SocialMediaProfile.objects.filter(id=profile_id).exists())

    def test_delete_social_media_profile_anonymous_is_unauthenticated(self) -> None:
        self._handle_user_login(None)
        profile_id = self.social_media_profile_1["id"]

        response = self._delete_fixture(object="SocialMediaProfile", object_id=profile_id)

        self.assertGraphQLUnauthenticated(response)
        self.assertTrue(SocialMediaProfile.objects.filter(id=profile_id).exists())
