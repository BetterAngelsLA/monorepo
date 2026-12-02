from typing import Any

from django.core.management.base import BaseCommand, CommandError

from accounts.models import User
from hmis.enums import HmisInstance
from hmis.models import HmisUserLink


class Command(BaseCommand):
    """Provision the Clarity -> BetterAngels user link.

    ``hmisSessionLink`` refuses any Clarity user that has no row here, so this
    is the only way an account becomes able to sign in with HMIS credentials.
    """

    help = "Link a BetterAngels user to a Clarity (HMIS) user id."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("email", help="BetterAngels user email")
        parser.add_argument("hmis_user_id", type=int, help="Clarity user id")
        parser.add_argument(
            "--instance",
            default=HmisInstance.PRODUCTION,
            choices=[choice.value for choice in HmisInstance],
            help="Which Clarity instance the id belongs to (default: production)",
        )
        parser.add_argument("--hmis-email", default=None, help="Clarity email, for audit")
        parser.add_argument("--unlink", action="store_true", help="Remove the link instead")

    def handle(self, *args: Any, **options: Any) -> None:
        email = options["email"]
        instance = options["instance"]

        try:
            user = User.objects.get(email__iexact=email)
        except User.DoesNotExist as exc:
            raise CommandError(f"No BetterAngels user with email {email}") from exc

        if options["unlink"]:
            deleted, _ = HmisUserLink.objects.filter(user=user, hmis_instance=instance).delete()
            self.stdout.write(self.style.SUCCESS(f"Removed {deleted} link(s) for {email}"))
            return

        link, created = HmisUserLink.objects.update_or_create(
            hmis_instance=instance,
            hmis_user_id=options["hmis_user_id"],
            defaults={"user": user, "hmis_email": options["hmis_email"]},
        )
        verb = "Created" if created else "Updated"
        self.stdout.write(
            self.style.SUCCESS(f"{verb} link: {email} -> {link.hmis_instance}:{link.hmis_user_id}")
        )
