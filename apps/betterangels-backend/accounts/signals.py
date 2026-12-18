import logging

from django.conf import settings
from django.core.exceptions import ObjectDoesNotExist
from django.db import DatabaseError
from organizations.models import Organization

from .models import User

logger = logging.getLogger(__name__)


# ── Local dev data setup ──────────────────────────────────────────────
# Connected via AppConfig.ready() with sender=self — fires once, not per-app.

TEST_ORG_NAME = "test_org"


def setup_local_dev_data(sender: object, **kwargs: object) -> None:
    """Create test users and org — local dev only.

    Role assignment is deferred to ``assign_local_dev_roles`` which runs after
    all migration app tables exist.
    """
    if not settings.IS_LOCAL_DEV:
        return

    _ensure_test_users()
    _ensure_test_org()


def _ensure_test_users() -> None:
    """Idempotent: create admin + agent with known passwords."""
    admin, _ = User.objects.get_or_create(
        username="admin",
        defaults={
            "email": "admin@example.com",
            "password": "password",
            "first_name": "Admin",
            "has_accepted_privacy_policy": True,
            "has_accepted_tos": True,
        },
    )
    User.objects.filter(username="admin").update(
        is_superuser=True,
        is_staff=True,
        first_name="Admin",
        has_accepted_privacy_policy=True,
        has_accepted_tos=True,
    )
    if not admin.check_password("password"):
        admin.set_password("password")
        admin.save(update_fields=["password"])

    agent, _ = User.objects.get_or_create(
        username="agent",
        defaults={
            "email": "agent@example.com",
            "password": "password",
            "first_name": "Carolyn",
        },
    )
    if not agent.check_password("password"):
        agent.set_password("password")
        agent.save(update_fields=["password"])


def _ensure_test_org() -> None:
    """Idempotent: ensure test_org exists with presets and admin as owner.

    Role assignment is handled later by assign_local_dev_roles.
    Called on every post_migrate because the first signal may fire before
    all apps' tables/permission templates are ready.
    """
    from accounts.services import create_organization_with_presets

    # The idempotency this seeding relies on lives here, not in the service:
    # create_organization_with_presets always creates, so that naming an existing
    # organization cannot join it.
    if Organization.objects.filter(name=TEST_ORG_NAME).exists():
        return

    create_organization_with_presets(
        name=TEST_ORG_NAME,
        preset_names=["shelter", "outreach"],
        owner=User.objects.get(username="admin"),
        owner_roles=(),  # roles assigned by assign_local_dev_roles
    )


# ── Permission sync (all environments) ────────────────────────────────
# Connected via AppConfig.ready() with sender=self — fires once, not per-app.


def assign_local_dev_roles(sender: object, **kwargs: object) -> None:
    """Assign the local-dev test users their roles after migrations.

    Safe to call repeatedly — ``member_add`` is idempotent.
    """
    from accounts.services import member_add
    from notes.groups import CASEWORKER
    from shelters.groups import SHELTER_OPERATOR

    if not settings.IS_LOCAL_DEV:
        return

    try:
        from accounts.groups import ORG_ADMIN

        test_org = Organization.objects.get(name=TEST_ORG_NAME)
        admin = User.objects.get(username="admin")
        agent = User.objects.get(username="agent")

        member_add(
            email=admin.email or "admin@example.com",
            first_name="Admin",
            last_name="User",
            middle_name=None,
            organization=test_org,
            permission_templates=(ORG_ADMIN, SHELTER_OPERATOR, CASEWORKER),
        )
        member_add(
            email=agent.email or "agent@example.com",
            first_name=agent.first_name or "",
            last_name=agent.last_name or "",
            middle_name=None,
            organization=test_org,
            permission_templates=(SHELTER_OPERATOR, CASEWORKER),
        )
    except ObjectDoesNotExist, DatabaseError:
        # The test org, its users, or its permission groups may not exist yet on an
        # early post_migrate run.  Scoped like the reconcile guard above so a logic
        # error here surfaces instead of leaving the dev fixtures silently roleless.
        logger.warning("Skipping local dev role assignment — test org or users not ready yet.", exc_info=True)
