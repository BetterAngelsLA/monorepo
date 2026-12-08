from typing import TYPE_CHECKING

from django.db.models import Manager, QuerySet

if TYPE_CHECKING:
    from accounts.models import User

    from .models import Task


class TaskManager(Manager["Task"]):
    def tasks_for_user(self, user: "User", is_hmis_user: bool = False) -> QuerySet["Task"]:
        qs = self.get_queryset().select_related(
            "client_profile",
            "created_by",
            "note",
            "organization",
            "assignee",
            "team",
        )

        if is_hmis_user:
            # A Clarity client id names a client in any agency, so the id alone
            # is not a scope: the tasks a session sees are its own
            # organizations' tasks.
            return qs.exclude(client_hmis_id="").filter(organization__in=user.organizations_organization.all())

        return qs.filter(client_profile__isnull=False)
