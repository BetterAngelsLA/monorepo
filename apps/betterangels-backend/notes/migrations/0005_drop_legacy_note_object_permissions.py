"""Drop the per-model guardian permission tables (ADR 0001 §2.5).

Notes, service requests and their attachments are grant-authorised, and note
attachments ride the note gate.  These four tables held the per-record rows the
legacy path wrote at creation; no code reads them after the cutovers, so retire
them with the guardian dependency.
"""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("notes", "0004_alter_note_team"),
    ]

    operations = [
        migrations.DeleteModel(
            name="NoteGroupObjectPermission",
        ),
        migrations.DeleteModel(
            name="NoteUserObjectPermission",
        ),
        migrations.DeleteModel(
            name="ServiceRequestGroupObjectPermission",
        ),
        migrations.DeleteModel(
            name="ServiceRequestUserObjectPermission",
        ),
    ]
