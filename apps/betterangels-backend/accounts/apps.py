from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _seed_on_migrate(sender: AppConfig, **kwargs: object) -> None:
    from accounts.seed import (
        retire_superseded_phantom_permissions,
        seed_org_root_action_permissions,
    )
    from accounts.services import sync_roles

    # Bind the org-root action codenames (member management and app entry) to
    # the Organization ContentType BEFORE sync_roles resolves RoleDef
    # permissions, so they bind the real rows (and the phantom retirement below
    # can drop the old synthesized ones).
    seed_org_root_action_permissions()
    sync_roles()
    # Drop phantom Permission/ContentType rows superseded by real-model binding
    # (reports.view_reports, organizations.*) once roles/backfills have
    # converged onto the real rows.  Idempotent — a no-op on DBs that never
    # synthesized them.
    retire_superseded_phantom_permissions()


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "accounts"

    def ready(self) -> None:
        from post_office.settings import get_celery_enabled
        from post_office.signals import email_queued

        from .signals import (
            assign_local_dev_roles,
            setup_local_dev_data,
        )
        from .tasks import queued_mail_handler

        if get_celery_enabled():
            email_queued.receivers.clear()
            email_queued.connect(queued_mail_handler)

        post_migrate.connect(_seed_on_migrate, sender=self)

        # Connect with sender=self so handlers fire exactly once (not per-app).
        # dispatch_uid prevents duplicate registration if ready() is re-called.
        post_migrate.connect(
            setup_local_dev_data,
            sender=self,
            dispatch_uid="setup_local_dev_data",
        )
        post_migrate.connect(
            assign_local_dev_roles,
            sender=self,
            dispatch_uid="assign_local_dev_roles",
        )
