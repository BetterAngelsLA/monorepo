from typing import Any, Dict, List, Optional

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from organizations.models import Organization

from accounts.models import User
from clients.models import ClientProfile
from notes.models import Note
from tasks.models import Task

# ---------------------------------------------------------------------------
# Task
# ---------------------------------------------------------------------------


#: FKs that a task's payload never re-points: the parents are loaded and
#: authorized before the service runs, and an update cannot change them.  Django
#: validates every FK with its own query inside ``full_clean()``, so excluding
#: these saves one query per field per task without skipping any rule — the
#: per-item fields (team, assignee) stay validated and ``clean()``, which owns
#: the assignee-in-org rule, always runs.
# `hmis_note_hmis_id` is deliberately absent: it is a plain CharField now, not a
# parent FK, so `full_clean` must check its length. Without that an over-long
# Clarity id reaches the INSERT and raises DataError, which is not an
# IntegrityError and so is not converted for the caller.
_PARENT_FK_FIELDS = (
    "note",
    "client_profile",
    "organization",
    "created_by",
)


def _validate(task: Task) -> None:
    """``full_clean`` without the per-FK existence queries, constraints intact.

    Django validates every foreign key with its own query and skips a constraint
    when *any* field it references is excluded — and the constraints here
    reference the parent FKs, so a plain ``exclude`` would silently downgrade
    them to database errors.  Excluding the fields and re-running the constraint
    check without an exclusion keeps both.
    """
    task.full_clean(exclude=_PARENT_FK_FIELDS, validate_constraints=False)
    task.validate_constraints()


@transaction.atomic
def task_create(
    *,
    user: User,
    organization: Organization,
    data: List[Dict[str, Any]],
    note: Optional[Note] = None,
    hmis_note_hmis_id: str = "",
    client_profile: Optional[ClientProfile] = None,
    client_hmis_id: str = "",
) -> List[Task]:
    """Create one or more Tasks.

    Authority is the caller's to check (``require_can`` at *organization*,
    RFC 0003); CHANGE/DELETE ride the org role's ``can_obj`` arm instead of
    guardian rows — none are written here.
    """
    created: List[Task] = []

    for item in data:
        task = Task(
            summary=item.get("summary", ""),
            description=item.get("description") or "",
            status=item.get("status") or Task.Status.TO_DO,
            team_id=item.get("team_id"),
            assignee_id=item.get("assignee_id"),
            note=note,
            hmis_note_hmis_id=hmis_note_hmis_id,
            client_profile=client_profile,
            client_hmis_id=client_hmis_id,
            created_by=user,
            organization=organization,
        )
        _validate(task)

        try:
            task.save()
        except IntegrityError as e:
            # full_clean checks the constraints first, so reaching this means
            # a concurrent write landed between the check and the insert.
            raise ValidationError(str(e)) from e

        created.append(task)

    return created


def task_update(
    *,
    task: Task,
    data: Dict[str, Any],
) -> Task:
    """Update a Task. Caller is responsible for permission checks."""
    fields = [field for field in data if field != "id"]
    if not fields:
        return task

    for field in fields:
        setattr(task, field, data[field])

    _validate(task)
    # Write the payload's columns, not the whole row: a concurrent edit to any
    # other column must survive.  ``updated_at`` is ``auto_now``, so it only
    # refreshes when it is named.
    task.save(update_fields=[*fields, "updated_at"])
    return task


def task_delete(*, task: Task) -> int:
    """Delete a Task. Caller is responsible for permission checks."""
    deleted_id = task.id
    task.delete()
    return deleted_id
