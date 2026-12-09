"""Tests for the touch markers ``0003`` maintains.

The views that consume them are covered elsewhere; what is pinned here is the mechanism
itself — a write to a child row becomes a touch on its parent, and an attachment touches
whichever parent its content type names. Without this, ``client_summary`` cannot go
incremental, and ``note_document_count`` stays stale until the note is edited.
"""

import pytest
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from model_bakery import baker

from clients.models import ClientProfile
from common.models import Attachment
from notes.models import Note
from tasks.models import Task


def rows_of(table: str) -> list[dict[str, object]]:
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT * FROM analytics.{table}")
        columns = [column[0] for column in cursor.description or ()]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]


@pytest.mark.django_db
def test_creating_a_child_touches_its_client() -> None:
    client = baker.make(ClientProfile, first_name="Dale")

    assert rows_of("client_profile_touch") == []

    baker.make(Task, client_profile=client, summary="Follow up")

    (touch,) = rows_of("client_profile_touch")
    assert touch["client_profile_id"] == client.pk
    assert touch["touched_at"] is not None


@pytest.mark.django_db
def test_reassigning_a_child_touches_both_clients() -> None:
    """The old client's counts are stale too, so a move has to touch both sides."""
    first = baker.make(ClientProfile, first_name="Dale")
    second = baker.make(ClientProfile, first_name="Grace")
    task = baker.make(Task, client_profile=first, summary="Follow up")

    # Clear the INSERT's touch so the set below is attributable to the move alone — with
    # that row still present, a NEW-only update branch would pass this test too.
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM analytics.client_profile_touch")

    task.client_profile = second
    task.save()

    touched = {row["client_profile_id"] for row in rows_of("client_profile_touch")}
    assert touched == {first.pk, second.pk}


@pytest.mark.django_db
def test_an_attachment_touches_the_parent_its_content_type_names() -> None:
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client)

    baker.make(
        Attachment,
        content_type=ContentType.objects.get_for_model(Note),
        object_id=note.pk,
        mime_type="application/pdf",
    )
    baker.make(
        Attachment,
        content_type=ContentType.objects.get_for_model(ClientProfile),
        object_id=client.pk,
        mime_type="application/pdf",
    )

    assert [row["note_id"] for row in rows_of("note_touch")] == [note.pk]
    assert [row["client_profile_id"] for row in rows_of("client_profile_touch")] == [client.pk]
