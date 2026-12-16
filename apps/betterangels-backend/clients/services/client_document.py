from typing import Iterable, cast

from django.conf import settings

from accounts.models import User
from accounts.selectors import resolve_permission_group
from clients.models import ClientDocument, ClientProfile
from common.constants import DEFAULT_DOCUMENT_CONTENT_TYPES, DEFAULT_IMAGE_CONTENT_TYPES
from common.services import file_upload
from common.services.file_upload import (
    AttachmentUploadConfig,
    UploadConfirmation,
    UploadRequest,
)
from common.services.types import AuthorizedPresignedUploadBatch
from notes.groups import CASEWORKER

# TODO: upload_path="attachments" is too generic — it dates from before the
# shared pipeline existed.  It should be "client_documents" for consistency
# with note_attachments / shelters.  Changing it requires a data migration
# to update existing S3 keys and Attachment.file values in the DB.
CLIENT_DOCUMENT_CONFIG = AttachmentUploadConfig(
    upload_path="attachments",
    service_name="client_document",
    allowed_content_types=DEFAULT_DOCUMENT_CONTENT_TYPES | DEFAULT_IMAGE_CONTENT_TYPES,
    max_file_size=settings.CLIENT_DOCUMENT_MAX_FILE_SIZE,
)


def create_presigned_uploads(
    *,
    user: User,
    uploads: Iterable[UploadRequest],
) -> AuthorizedPresignedUploadBatch:
    """Generate presigned S3 URLs and upload tokens for client documents (Phase 1)."""
    return file_upload.create_presigned_uploads(
        user=user,
        uploads=uploads,
        config=CLIENT_DOCUMENT_CONFIG,
    )


def resolve_upload(
    *,
    user: User,
    client_profile: ClientProfile,
    documents: Iterable[UploadConfirmation],
) -> list[ClientDocument]:
    """Validate tokens + S3 → create client-document rows for a client profile.

    Records the uploader's org on ``upload_org`` — the write anchor the grant
    predicate reads — and writes no per-record permission rows.  Reads stay
    SHARED; update and delete are gated on the upload org by
    ``ClientDocument.org_via``.

    The org still comes from the legacy caseworker group until upload surfaces
    name an organization explicitly.  That is the existing behaviour and keeps
    uploads from older app builds working; the guardian rows it used to drive
    are no longer written.  A grant-only caseworker has no legacy group to
    resolve; they must still be allowed to upload, with a NULL ``upload_org``
    until the payload can name the org explicitly.
    """
    try:
        upload_org_id = resolve_permission_group(user, template=CASEWORKER).organization_id
    except PermissionError:
        upload_org_id = None

    attached = file_upload.create_attachment_records(
        user=user,
        content_object=client_profile,
        uploads=documents,
        config=CLIENT_DOCUMENT_CONFIG,
        upload_org_id=upload_org_id,
        attachment_model=ClientDocument,
    )

    return cast(list[ClientDocument], attached)
