"""How a client merge shows up in the incremental analytics views.

``clients.services.merge`` re-points children with ``QuerySet.update()``, which bypasses
``auto_now``. These tests pin the contract: the service bumps the child's ``updated_at`` so
each activity view's ``*_cursor_ts`` moves, the merged source's ``client_summary`` row
becomes a marker, and the target's aggregate counts update.
"""

from datetime import datetime, timedelta

import pytest
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.utils import timezone
from model_bakery import baker

from accounts.models import Organization, User
from clients.models import ClientProfile
from clients.services.merge import merge_execute, merge_undo
from common.models import Attachment
from notes.models import Note
from referrals.models import Referral
from tasks.models import Task


def rows_of(view: str) -> list[dict[str, object]]:
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT * FROM analytics.{view}")
        columns = [column[0] for column in cursor.description or ()]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]


def timestamp(row: dict[str, object], column: str) -> datetime:
    value = row[column]
    assert isinstance(value, datetime), f"{column} is not a timestamp: {value!r}"
    return value


def summary_row(client: ClientProfile) -> dict[str, object]:
    rows = [row for row in rows_of("client_summary") if row["client_id"] == client.pk]
    assert len(rows) == 1, f"expected one client_summary row for #{client.pk}, got {rows}"
    return rows[0]


def seed_source() -> tuple[ClientProfile, ClientProfile, User, Note, Task, Referral, Attachment]:
    org = baker.make(Organization)
    user = baker.make(User)
    source = baker.make(ClientProfile, first_name="Source")
    target = baker.make(ClientProfile, first_name="Target")
    ct = ContentType.objects.get_for_model(ClientProfile)

    note = baker.make(Note, client_profile=source, organization=org)
    task = baker.make(Task, client_profile=source, summary="Follow up")
    referral = baker.make(Referral, client_profile=source)
    attachment = baker.make(Attachment, content_type=ct, object_id=source.pk, mime_type="application/pdf")

    return source, target, user, note, task, referral, attachment


@pytest.mark.django_db
def test_merge_repoints_activity_rows_and_moves_their_cursors() -> None:
    source, target, user, note, task, referral, attachment = seed_source()

    old = timezone.now() - timedelta(minutes=5)
    Note.objects.filter(pk=note.pk).update(updated_at=old)
    Task.objects.filter(pk=task.pk).update(updated_at=old)
    Referral.objects.filter(pk=referral.pk).update(updated_at=old)
    Attachment.objects.filter(pk=attachment.pk).update(updated_at=old)

    (interaction_before,) = rows_of("client_interaction")
    (task_before,) = rows_of("client_task")
    (referral_before,) = rows_of("client_referral")
    (document_before,) = rows_of("client_document")
    target_before = summary_row(target)

    merge_execute(source_ids=[source.pk], target_id=target.pk, performed_by=user)

    (interaction,) = rows_of("client_interaction")
    (task_row,) = rows_of("client_task")
    (referral_row,) = rows_of("client_referral")
    (document,) = rows_of("client_document")

    assert (interaction["client_id"], interaction["note_id"]) == (target.pk, note.pk)
    assert (task_row["client_id"], task_row["task_id"]) == (target.pk, task.pk)
    assert (referral_row["client_id"], referral_row["referral_id"]) == (target.pk, referral.pk)
    assert (document["client_id"], document["attachment_id"]) == (target.pk, attachment.pk)

    assert not any(row["is_deleted"] for row in (interaction, task_row, referral_row, document))

    assert timestamp(interaction, "note_cursor_ts") > timestamp(interaction_before, "note_cursor_ts")
    assert timestamp(task_row, "task_cursor_ts") > timestamp(task_before, "task_cursor_ts")
    assert timestamp(referral_row, "referral_cursor_ts") > timestamp(referral_before, "referral_cursor_ts")
    assert timestamp(document, "document_cursor_ts") > timestamp(document_before, "document_cursor_ts")

    source_after = summary_row(source)
    assert source_after["is_deleted"] is True

    target_after = summary_row(target)
    assert target_after["is_deleted"] is False
    assert target_after["client_task_count"] == 1
    assert target_after["client_document_count"] == 1
    assert timestamp(target_after, "client_cursor_ts") > timestamp(target_before, "client_cursor_ts")


@pytest.mark.django_db
def test_undo_restores_activity_rows_and_moves_their_cursors() -> None:
    source, target, user, note, task, referral, attachment = seed_source()

    merge_execute(source_ids=[source.pk], target_id=target.pk, performed_by=user)

    old = timezone.now() - timedelta(minutes=5)
    Note.objects.filter(pk=note.pk).update(updated_at=old)
    Task.objects.filter(pk=task.pk).update(updated_at=old)
    Referral.objects.filter(pk=referral.pk).update(updated_at=old)
    Attachment.objects.filter(pk=attachment.pk).update(updated_at=old)
    ClientProfile.objects.including_merged().filter(pk=source.pk).update(updated_at=old)

    merge_undo(target_id=target.pk, performed_by=user)

    (interaction,) = rows_of("client_interaction")
    (task_row,) = rows_of("client_task")
    (referral_row,) = rows_of("client_referral")
    (document,) = rows_of("client_document")

    assert (interaction["client_id"], interaction["note_id"]) == (source.pk, note.pk)
    assert (task_row["client_id"], task_row["task_id"]) == (source.pk, task.pk)
    assert (referral_row["client_id"], referral_row["referral_id"]) == (source.pk, referral.pk)
    assert (document["client_id"], document["attachment_id"]) == (source.pk, attachment.pk)

    assert not any(row["is_deleted"] for row in (interaction, task_row, referral_row, document))

    assert timestamp(interaction, "note_cursor_ts") > old
    assert timestamp(task_row, "task_cursor_ts") > old
    assert timestamp(referral_row, "referral_cursor_ts") > old
    assert timestamp(document, "document_cursor_ts") > old

    source_after = summary_row(source)
    assert source_after["is_deleted"] is False
    assert source_after["client_task_count"] == 1
    assert source_after["client_document_count"] == 1
    assert timestamp(source_after, "client_cursor_ts") > old
