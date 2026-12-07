from urllib.parse import urlsplit

from django.conf import settings
from django.db import migrations, models


def backfill_host(apps, schema_editor):
    """Put existing links on the Clarity instance this deployment talks to.

    The field had to be added empty so the migration can run without a prompt;
    without a host those rows would never match a login again and the users
    would be asked to re-link (which the email guard now refuses).
    """
    parts = urlsplit(getattr(settings, "HMIS_BACKFILL_HOST", ""))
    hostname = (parts.hostname or "").strip().lower()

    if hostname:
        host = (
            f"{hostname}:{parts.port}"
            if parts.port and parts.port not in (80, 443)
            else hostname
        )
    else:
        host = ""

    HmisUserLink = apps.get_model("hmis", "HmisUserLink")

    if not host:
        if HmisUserLink.objects.exists():
            raise RuntimeError(
                "HMIS_BACKFILL_HOST must name the Clarity host for existing HmisUserLink rows"
            )

        return

    HmisUserLink.objects.filter(hmis_host="").update(hmis_host=host)


class Migration(migrations.Migration):
    dependencies = [
        ("hmis", "0009_drop_hmis_client_profile"),
    ]

    operations = [
        migrations.AddField(
            model_name="hmisuserlink",
            name="hmis_host",
            field=models.CharField(db_index=True, default="", max_length=255),
            preserve_default=False,
        ),
        migrations.AlterField(
            model_name="hmisuserlink",
            name="hmis_user_id",
            field=models.PositiveIntegerField(),
        ),
        migrations.RunPython(backfill_host, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="hmisuserlink",
            constraint=models.UniqueConstraint(
                fields=("hmis_host", "hmis_user_id"),
                name="hmis_user_link_host_user_unique",
            ),
        ),
    ]
