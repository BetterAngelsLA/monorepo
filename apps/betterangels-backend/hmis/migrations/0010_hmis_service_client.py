from django.db import migrations, models


def backfill_client_hmis_id(apps, schema_editor):
    ServiceLink = apps.get_model("hmis", "HmisNoteServiceRequest")
    LocationLink = apps.get_model("hmis", "HmisNoteLocation")
    Task = apps.get_model("tasks", "Task")

    links = list(ServiceLink.objects.filter(client_hmis_id=""))
    if not links:
        return

    note_ids = {link.note_hmis_id for link in links}

    location_clients = {
        (note_id, organization_id): client_id
        for note_id, organization_id, client_id in (
            LocationLink.objects.filter(note_hmis_id__in=note_ids)
            .exclude(client_hmis_id="")
            .values_list("note_hmis_id", "organization_id", "client_hmis_id")
        )
    }
    task_clients = {
        (note_id, organization_id): client_id
        for note_id, organization_id, client_id in (
            Task.objects.filter(hmis_note_hmis_id__in=note_ids)
            .exclude(client_hmis_id="")
            .values_list("hmis_note_hmis_id", "organization_id", "client_hmis_id")
        )
    }

    changed = []
    for link in links:
        key = (link.note_hmis_id, link.organization_id)
        client_id = location_clients.get(key) or task_clients.get(key)
        if client_id:
            link.client_hmis_id = client_id
            changed.append(link)

    if changed:
        ServiceLink.objects.bulk_update(changed, ["client_hmis_id"])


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
