"""Management command to provision Roles from the code-owned RoleDefs.

Usage:  ``python manage.py sync_roles``

Idempotent — safe to call repeatedly.  Runs the same Role provisioning the
``post_migrate`` hook runs: sync each ``RoleDef``'s permissions and ``is_global``
flag onto its ``Role`` row.
"""

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Provision Roles from the code-owned RoleDefs (ADR 0001)"

    def handle(self, **options: object) -> None:
        from accounts.services import sync_roles

        sync_roles()
        self.stdout.write("✓ Roles provisioned")
        self.stdout.write(self.style.SUCCESS("Roles are up to date."))
