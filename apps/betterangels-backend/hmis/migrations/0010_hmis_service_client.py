from django.db import migrations, models


def backfill_client_hmis_id(apps, schema_editor):
    ServiceLink = apps.get_model("hmis", "HmisNoteServiceRequest")
    LocationLink = apps.get_model("hmis", "HmisNoteLocation")
    Task = apps.get_model("tasks", "Task")

    for link in ServiceLink.objects.filter(client_hmis_id=""):
        client_id = (
            LocationLink.objects.filter(
                note_hmis_id=link.note_hmis_id,
                organization_id=link.organization_id,
            )
            .values_list("client_hmis_id", flat=True)
            .first()
        ) or (
            Task.objects.filter(
                hmis_note_hmis_id=link.note_hmis_id,
                organization_id=link.organization_id,
            )
            .exclude(client_hmis_id="")
            .values_list("client_hmis_id", flat=True)
            .first()
        )
        if client_id:
            link.client_hmis_id = client_id
            link.save(update_fields=["client_hmis_id"])


class Migration(migrations.Migration):
    dependencies = [("hmis", "0009_drop_hmis_client_profile")]

    operations = [
        migrations.AddField(
            model_name="hmisnoteservicerequest",
            name="client_hmis_id",
            field=models.CharField(blank=True, db_index=True, max_length=50),
        ),
        migrations.RunPython(backfill_client_hmis_id, migrations.RunPython.noop),
    ]
