from typing import Any

from django.core.management.base import BaseCommand, CommandError

from accounts.models import User
from hmis.models import HmisUserLink
from hmis.services import hmis_host_from_url


class Command(BaseCommand):
    help = "Deliberately link (or unlink) a BetterAngels user to a Clarity identity."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--email", required=True)
        parser.add_argument("--host", required=True, help="Clarity host, e.g. la.clarityhs.com")
        parser.add_argument("--hmis-user-id", required=True, type=int)
        parser.add_argument("--unlink", action="store_true")

    def handle(self, *args: Any, **options: Any) -> None:
        email = options["email"].strip().lower()
        raw_host = options["host"]
        host = hmis_host_from_url(raw_host if "://" in raw_host else f"https://{raw_host}")
        hmis_user_id = options["hmis_user_id"]

        link = HmisUserLink.objects.filter(hmis_host=host, hmis_user_id=hmis_user_id).first()

        user = User.objects.filter(email=email).first()

        if options["unlink"]:
            if link is None:
                raise CommandError("No link exists for that identity.")
            # Allow recovery of a link whose user was deleted or whose email
            # changed; only refuse when an existing account contradicts it.
            if user is not None and link.user_id != user.id:
                raise CommandError("That Clarity identity is linked to another user.")
            link.delete()
            self.stdout.write(self.style.SUCCESS("Link removed."))
            return

        if user is None:
            raise CommandError("No matching BetterAngels account.")

        if link is not None and link.user_id != user.id:
            raise CommandError("That Clarity identity is already linked to another user.")

        HmisUserLink.objects.update_or_create(
            hmis_host=host,
            hmis_user_id=hmis_user_id,
            defaults={"user": user},
        )
        self.stdout.write(self.style.SUCCESS(f"Linked user {user.pk} to {host}/{hmis_user_id}."))
