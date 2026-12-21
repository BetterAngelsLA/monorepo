"""Drop the per-model guardian permission tables (ADR 0001 §2.5).

These two tables held object-level permission rows for ``Attachment``.  The
client-document cutover moved that authority to the upload org on
``ClientDocument`` (``org_via = ("upload_org",)``), and nothing reads
per-record permission rows any more.  The data backfill that needed the tables
(``common/0005``) has already run; this migration retires them.
"""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("common", "0005_backfill_attachment_upload_org"),
    ]

    operations = [
        migrations.DeleteModel(
            name="AttachmentGroupObjectPermission",
        ),
        migrations.DeleteModel(
            name="AttachmentUserObjectPermission",
        ),
    ]
