from urllib.parse import urlsplit

from django.conf import settings
from django.db import migrations, models
from django.db.models import Count


def _normalized_host(raw: str) -> str:
    """Normalize a host or URL exactly like the login path does.

    A bare host (the form the link command documents) gets a scheme so it is
    accepted here too, rather than failing with a misleading "must name the
    host" error.
    """
    if "://" not in raw:
        raw = f"https://{raw}"

    parts = urlsplit(raw)
    hostname = (parts.hostname or "").strip().lower()

    if not hostname:
        raise RuntimeError("HMIS_BACKFILL_HOST must name the Clarity host for existing HmisUserLink rows")

    try:
        port = parts.port
    except ValueError:
        raise RuntimeError("HMIS_BACKFILL_HOST must name the Clarity host for existing HmisUserLink rows")

    if port and port not in (80, 443):
        return f"{hostname}:{port}"

    return hostname


def backfill_host(apps, schema_editor):
    """Put existing links on the Clarity instance this deployment talks to.

    The field had to be added empty so the migration can run without a prompt;
    without a host those rows would never match a login again and the users
    would be asked to re-link (which the email guard now refuses).
    """
    raw_backfill = getattr(settings, "HMIS_BACKFILL_HOST", "")
    raw_deployment = getattr(settings, "HMIS_REST_URL", "")

    HmisUserLink = apps.get_model("hmis", "HmisUserLink")
    has_rows = HmisUserLink.objects.exists()

    if not raw_backfill.strip():
        if has_rows:
            raise RuntimeError("HMIS_BACKFILL_HOST must name the Clarity host for existing HmisUserLink rows")

        return

    host = _normalized_host(raw_backfill)

    # Refuse a host this deployment does not actually talk to: the links would
    # be stamped with a host that can never match, and the new email guard
    # would prevent those users from re-creating the link by signing in.
    if raw_deployment.strip():
        deployment_host = _normalized_host(raw_deployment)
        allow_change = getattr(settings, "HMIS_BACKFILL_ALLOW_INSTANCE_CHANGE", False)

        if host != deployment_host and not allow_change:
            raise RuntimeError(
                "HMIS_BACKFILL_HOST does not match HMIS_REST_URL "
                f"({host!r} != {deployment_host!r}); set "
                "HMIS_BACKFILL_ALLOW_INSTANCE_CHANGE=true only if the existing "
                "links were verified against that other instance"
            )

    HmisUserLink.objects.filter(hmis_host="").update(hmis_host=host)


def prepare_reverse(apps, schema_editor):
    """Fail with instructions if two hosts share a Clarity user id.

    The old schema had a global unique constraint on `hmis_user_id`; rolling
    back to it cannot represent the host-scoped rows this migration allows.
    """
    HmisUserLink = apps.get_model("hmis", "HmisUserLink")
    duplicates = (
        HmisUserLink.objects.values("hmis_user_id")
        .annotate(total=Count("id"))
        .filter(total__gt=1)
        .values_list("hmis_user_id", flat=True)[:5]
    )

    duplicate_ids = list(duplicates)
    if duplicate_ids:
        raise RuntimeError(
            "Cannot reverse 0010: the same Clarity user id exists on multiple hosts "
            f"({duplicate_ids}). Remove the duplicate links first."
        )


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
        # Add the replacement before dropping the old unique constraint: the
        # table must never be without a uniqueness backstop for a Clarity id.
        migrations.AddConstraint(
            model_name="hmisuserlink",
            constraint=models.UniqueConstraint(
                fields=("hmis_host", "hmis_user_id"),
                name="hmis_user_link_host_user_unique",
            ),
        ),
        migrations.AlterField(
            model_name="hmisuserlink",
            name="hmis_user_id",
            field=models.PositiveIntegerField(),
        ),
        migrations.RunPython(backfill_host, prepare_reverse),
    ]
