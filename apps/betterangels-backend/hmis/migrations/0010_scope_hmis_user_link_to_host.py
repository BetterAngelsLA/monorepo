from urllib.parse import urlparse

from django.conf import settings
from django.db import migrations, models


def backfill_host(apps, schema_editor):
    """Put existing links on the Clarity instance this deployment talks to.

    The field had to be added empty so the migration can run without a prompt;
    without a host those rows would never match a login again and the users
    would be asked to re-link (which the email guard now refuses).
    """
    hmis_rest_url = getattr(settings, "HMIS_REST_URL", "")
    host = urlparse(hmis_rest_url).netloc.strip().lower()

    HmisUserLink = apps.get_model("hmis", "HmisUserLink")

    if not host:
        if HmisUserLink.objects.exists():
            raise RuntimeError(
                "HMIS_REST_URL must name a host to backfill existing HmisUserLink rows"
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
