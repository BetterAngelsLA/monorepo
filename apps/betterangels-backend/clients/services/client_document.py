from typing import Iterable, cast

from django.conf import settings

from accounts.models import User
from clients.models import ClientDocument, ClientProfile
from common.constants import DEFAULT_DOCUMENT_CONTENT_TYPES, DEFAULT_IMAGE_CONTENT_TYPES
from common.services import file_upload
from common.services.file_upload import (
    AttachmentUploadConfig,
    UploadConfirmation,
    UploadRequest,
)
from common.services.types import AuthorizedPresignedUploadBatch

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
    upload_org_id: int,
) -> list[ClientDocument]:
    """Validate tokens + S3 → create client-document rows for a client profile.

    The caller names the upload organization; ``upload_org`` is the write anchor
    the grant predicate reads.  No per-record permission rows are written.
    Reads stay SHARED; update and delete are gated on the upload org by
    ``ClientDocument.org_via``.
    """
    attached = file_upload.create_attachment_records(
        user=user,
        content_object=client_profile,
        uploads=documents,
        config=CLIENT_DOCUMENT_CONFIG,
        upload_org_id=upload_org_id,
        attachment_model=ClientDocument,
    )

    return cast(list[ClientDocument], attached)
