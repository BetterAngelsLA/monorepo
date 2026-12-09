"""Tests for the client activity views.

Three properties per view, matching the spike's invariants:

* the column list is exactly the agreed allowlist — adding a free-text or identifying
  column has to fail here, not in a review;
* the grain is what it claims, so a chart grouped by these columns counts what the PM
  expects;
* a row that is deleted, or that leaves the view's population, is still emitted with
  ``is_deleted`` set — an incremental sync cannot see a row disappear, so the marker is
  the only thing that tells it.

The per-entity views are the ones worth testing with data: a wrong join direction in
``note_provided_service`` still produces rows, just the wrong number of them.
"""

from datetime import datetime, timedelta

import pytest
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.utils import timezone
from model_bakery import baker

from accounts.models import Organization
from clients.models import ClientProfile
from common.models import Attachment
from notes.models import Note, OrganizationService, ServiceRequest
from referrals.models import Referral
from tasks.models import Task

VIEW_COLUMNS: dict[str, frozenset[str]] = {
    "client_interaction": frozenset(
        {
            "client_id",
            "note_id",
            "note_interacted_at",
            "note_created_at",
            "note_updated_at",
            "has_purpose",
            "is_submitted",
            "note_organization_id",
            "note_team_id",
            "has_location",
            "has_creator",
            "has_public_details",
            "has_private_details",
            "note_provided_service_count",
            "note_requested_service_count",
            "note_document_count",
            "note_cursor_ts",
            "is_deleted",
        }
    ),
    "note_provided_service": frozenset(
        {
            "note_service_link_id",
            "note_service_direction",
            "client_id",
            "note_id",
            "service_request_id",
            "service_id",
            "service_label",
            "service_organization_id",
            "note_organization_id",
            "note_interacted_at",
        }
    ),
    "note_requested_service": frozenset(
        {
            "note_service_link_id",
            "note_service_direction",
            "client_id",
            "note_id",
            "service_request_id",
            "service_id",
            "service_label",
            "service_organization_id",
            "note_organization_id",
            "note_interacted_at",
        }
    ),
    "service_rollup": frozenset(
        {
            "note_organization_id",
            "service_category",
            "service_label",
            "note_service_direction",
            "service_use_count",
            "distinct_client_count",
            "distinct_note_count",
            "last_used_at",
        }
    ),
    "client_task": frozenset(
        {
            "client_id",
            "task_id",
            "task_status",
            "is_assigned",
            "has_summary",
            "has_description",
            "task_organization_id",
            "task_team_id",
            "task_origin",
            "has_creator",
            "task_created_at",
            "task_updated_at",
            "task_cursor_ts",
            "is_deleted",
        }
    ),
    "client_document": frozenset(
        {
            "client_id",
            "attachment_id",
            "attachment_type",
            "document_namespace",
            "mime_type",
            "attachment_organization_id",
            "has_original_filename",
            "has_uploader",
            "document_created_at",
            "document_updated_at",
            "document_cursor_ts",
            "is_deleted",
        }
    ),
    "client_referral": frozenset(
        {
            "client_id",
            "referral_id",
            "referral_status",
            "shelter_id",
            "referral_organization_id",
            "has_referral_notes",
            "has_creator",
            "referral_created_at",
            "referral_updated_at",
            "referral_cursor_ts",
            "is_deleted",
        }
    ),
}


def columns_of(view: str) -> set[str]:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'analytics' AND table_name = %s
            """,
            [view],
        )
        return {row[0] for row in cursor.fetchall()}


def rows_of(view: str) -> list[dict[str, object]]:
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT * FROM analytics.{view}")
        column_names = [column[0] for column in cursor.description or ()]
        return [dict(zip(column_names, row)) for row in cursor.fetchall()]


def marker_rows() -> list[dict[str, object]]:
    with connection.cursor() as cursor:
        cursor.execute("SELECT * FROM analytics.delete_marker")
        column_names = [column[0] for column in cursor.description or ()]
        return [dict(zip(column_names, row)) for row in cursor.fetchall()]


def timestamp(row: dict[str, object], column: str) -> datetime:
    """Narrow a raw column to ``datetime``.

    ``rows_of`` widens every value to ``object``, which a comparison cannot use; this
    asserts the column really is a timestamp instead of casting past the check.
    """
    value = row[column]
    assert isinstance(value, datetime), f"{column} is not a timestamp: {value!r}"
    return value


@pytest.mark.django_db
@pytest.mark.parametrize(("view", "expected"), VIEW_COLUMNS.items())
def test_view_exposes_only_the_agreed_columns(view: str, expected: frozenset[str]) -> None:
    assert columns_of(view) == set(expected)


@pytest.mark.django_db
def test_service_link_views_record_both_directions_separately() -> None:
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    catalogue = baker.make(OrganizationService, organization=org, label="Tarp")
    provided = baker.make(ServiceRequest, service=catalogue, client_profile=client)
    requested = baker.make(ServiceRequest, service=catalogue, client_profile=client)

    note = baker.make(Note, client_profile=client, organization=org)
    note.provided_services.add(provided)
    note.requested_services.add(requested)

    assert [
        (row["note_service_direction"], row["service_id"], row["service_label"])
        for row in rows_of("note_provided_service")
    ] == [("provided", catalogue.pk, "Tarp")]
    assert [
        (row["note_service_direction"], row["service_id"], row["service_label"])
        for row in rows_of("note_requested_service")
    ] == [("requested", catalogue.pk, "Tarp")]

    rollup = {
        (row["note_service_direction"], row["service_label"], row["service_use_count"], row["distinct_client_count"])
        for row in rows_of("service_rollup")
    }
    assert rollup == {("provided", "Tarp", 1, 1), ("requested", "Tarp", 1, 1)}


@pytest.mark.django_db
def test_status_enums_export_as_labels() -> None:
    """A ``0/1/2`` is a guess for every consumer of the export; the label is not."""
    client = baker.make(ClientProfile, first_name="Dale")
    baker.make(Task, client_profile=client, summary="Follow up", status=Task.Status.COMPLETED)
    baker.make(Referral, client_profile=client, status=Referral.Status.ACCEPTED)

    (task,) = rows_of("client_task")
    (referral,) = rows_of("client_referral")

    assert task["task_status"] == "completed"
    assert referral["referral_status"] == "accepted"


@pytest.mark.django_db
def test_removing_a_link_drops_it_from_the_views() -> None:
    """The views are live, so a removal shows up here.

    Append-only is a property of a synced copy driven by a cursor, not of the view: a
    consumer syncing on `note_service_link_id` would keep the removed row. This test pins the half
    that lives in our database so the difference stays visible.
    """
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    catalogue = baker.make(OrganizationService, organization=org, label="Tarp")
    provided = baker.make(ServiceRequest, service=catalogue, client_profile=client)
    note = baker.make(Note, client_profile=client, organization=org)
    note.provided_services.add(provided)

    assert len(rows_of("note_provided_service")) == 1

    note.provided_services.remove(provided)

    assert rows_of("note_provided_service") == []
    assert rows_of("service_rollup") == []


@pytest.mark.django_db
def test_service_views_skip_notes_without_a_client() -> None:
    org = baker.make(Organization)
    unassigned = baker.make(Note, client_profile=None, organization=org)
    unassigned.provided_services.add(baker.make(ServiceRequest, client_profile=None))

    assert rows_of("note_provided_service") == []
    assert rows_of("client_interaction") == []


@pytest.mark.django_db
def test_task_presence_flags_do_not_expose_the_text() -> None:
    client = baker.make(ClientProfile, first_name="Dale")
    baker.make(Task, client_profile=client, summary="Follow up", description=None)
    baker.make(Task, client_profile=client, summary="Follow up", description="Call back tomorrow")

    rows = rows_of("client_task")
    flags = sorted((row["has_summary"], row["has_description"]) for row in rows)

    # `summary` is required, so its flag is always true — kept for a uniform surface.
    assert flags == [(True, False), (True, True)]
    assert "Follow up" not in str(rows)
    assert "Call back tomorrow" not in str(rows)


@pytest.mark.django_db
def test_task_origin_covers_every_parent_kind() -> None:
    """A boolean would report an HMIS-parented task as having no parent at all."""
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)

    baker.make(Task, client_profile=client, summary="From a note", note=note)
    baker.make(Task, client_profile=client, summary="From an HMIS note", hmis_note_hmis_id="517")
    baker.make(Task, client_profile=client, summary="No parent")

    origins = sorted(str(row["task_origin"]) for row in rows_of("client_task"))

    assert origins == ["hmis_note", "note", "standalone"]


@pytest.mark.django_db
def test_attachment_count_only_counts_note_attachments() -> None:
    """Client documents and note attachments share one table, split by content type."""
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)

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

    (interaction,) = rows_of("client_interaction")

    assert interaction["note_document_count"] == 1
    assert len(rows_of("client_document")) == 1


@pytest.mark.django_db
def test_deleting_a_task_emits_a_marker_for_its_own_key() -> None:
    """The marker carries the *source* table and id, not the view's column names."""
    client = baker.make(ClientProfile, first_name="Dale")
    task = baker.make(Task, client_profile=client, summary="Follow up")
    task_pk = task.pk

    task.delete()

    (marker,) = marker_rows()
    assert (marker["source_table"], marker["source_id"]) == ("public.tasks_task", task_pk)

    (row,) = rows_of("client_task")
    assert row["task_id"] == task_pk
    assert row["is_deleted"] is True
    assert row["client_id"] is None
    assert row["task_cursor_ts"] == marker["deleted_at"]


@pytest.mark.django_db
def test_deleting_a_client_marks_the_rows_it_unlinks() -> None:
    """``Task.client_profile`` is ``SET NULL``: no delete fires, so only the scope trigger sees it.

    Without the scope trigger the task survives, silently drops out of the view's
    ``client_profile_id IS NOT NULL`` filter, and an incremental sync keeps the stale row
    forever.
    """
    client = baker.make(ClientProfile, first_name="Dale")
    task = baker.make(Task, client_profile=client, summary="Follow up")

    client.delete()

    task.refresh_from_db()
    assert task.client_profile is None

    (row,) = rows_of("client_task")
    assert row["task_id"] == task.pk
    assert row["is_deleted"] is True


@pytest.mark.django_db
def test_a_reused_id_is_not_emitted_twice() -> None:
    """A recycled ``bigserial`` id must resolve to the live row, not to its old marker."""
    client = baker.make(ClientProfile, first_name="Dale")
    task = baker.make(Task, client_profile=client, summary="Follow up")
    reused_id = task.pk
    task.delete()

    baker.make(Task, id=reused_id, client_profile=client, summary="Replacement")

    assert [(row["task_id"], row["is_deleted"]) for row in rows_of("client_task")] == [(reused_id, False)]


@pytest.mark.django_db
def test_live_rows_carry_their_own_updated_at_as_the_cursor() -> None:
    """The cursor duplicates ``*_updated_at`` on live rows, and has to keep doing so."""
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    baker.make(Note, client_profile=client, organization=org)
    baker.make(Task, client_profile=client, summary="Follow up")
    baker.make(Referral, client_profile=client)
    baker.make(
        Attachment,
        content_type=ContentType.objects.get_for_model(ClientProfile),
        object_id=client.pk,
        mime_type="application/pdf",
    )

    (interaction,) = rows_of("client_interaction")
    (task,) = rows_of("client_task")
    (referral,) = rows_of("client_referral")
    (document,) = rows_of("client_document")

    assert interaction["note_cursor_ts"] == interaction["note_updated_at"]
    assert task["task_cursor_ts"] == task["task_updated_at"]
    assert referral["referral_cursor_ts"] == referral["referral_updated_at"]
    assert document["document_cursor_ts"] == document["document_updated_at"]
    assert not any(row["is_deleted"] for row in (interaction, task, referral, document))


@pytest.mark.django_db
def test_attaching_a_document_moves_the_notes_cursor() -> None:
    """Attaching a file saves nothing on the note, so only the touch marker can carry it.

    The note's ``updated_at`` is backdated so the assertion does not depend on the touch
    timestamp landing after the row's own — in production they are days apart, but inside
    one test they are the same instant.
    """
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)
    Note.objects.filter(pk=note.pk).update(updated_at=timezone.now() - timedelta(minutes=5))

    (before,) = rows_of("client_interaction")
    assert before["note_document_count"] == 0

    baker.make(
        Attachment,
        content_type=ContentType.objects.get_for_model(Note),
        object_id=note.pk,
        mime_type="application/pdf",
    )

    (after,) = rows_of("client_interaction")
    assert after["note_document_count"] == 1
    # The note itself was never written — that is the whole problem.
    assert after["note_updated_at"] == before["note_updated_at"]
    assert timestamp(after, "note_cursor_ts") > timestamp(before, "note_cursor_ts")


@pytest.mark.django_db
def test_deleting_a_client_document_emits_a_marker() -> None:
    """``common_attachment`` has no ``pghistory`` entry, so the marker is the only record."""
    client = baker.make(ClientProfile, first_name="Dale")
    attachment = baker.make(
        Attachment,
        content_type=ContentType.objects.get_for_model(ClientProfile),
        object_id=client.pk,
        mime_type="application/pdf",
    )
    attachment_pk = attachment.pk

    attachment.delete()

    (row,) = rows_of("client_document")
    assert row["attachment_id"] == attachment_pk
    assert row["is_deleted"] is True
    assert row["client_id"] is None


@pytest.mark.django_db
def test_deleting_a_client_marks_the_profile_and_its_tasks() -> None:
    """Two markers with two readers: the profile's own row, and the task that left with it."""
    client = baker.make(ClientProfile, first_name="Dale")
    client_pk = client.pk
    baker.make(Task, client_profile=client, summary="Follow up")

    client.delete()

    # Deleting a client also unlinks its tasks, so both kinds of marker exist here —
    # which is what makes the second assertion meaningful rather than vacuous.
    markers = marker_rows()
    assert {marker["source_table"] for marker in markers} == {
        "public.clients_clientprofile",
        "public.tasks_task",
    }

    (profile_marker,) = [marker for marker in markers if marker["source_table"] == "public.clients_clientprofile"]

    (row,) = rows_of("client_summary")
    assert row["client_id"] == client_pk
    assert row["is_deleted"] is True
    # A marker row has no live profile to read a timestamp from, so the cursor is the
    # deletion time — that is the whole point of the column.
    assert row["client_cursor_ts"] == profile_marker["deleted_at"]


@pytest.mark.django_db
def test_deleting_a_note_emits_a_marker() -> None:
    """``notes_note`` is the only source of ``client_interaction``, so a delete is otherwise
    invisible — only the marker arm can tell an incremental sync the note is gone."""
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)
    note_pk = note.pk

    note.delete()

    (marker,) = [row for row in marker_rows() if row["source_table"] == "public.notes_note"]
    assert marker["source_id"] == note_pk

    (row,) = rows_of("client_interaction")
    assert row["note_id"] == note_pk
    assert row["is_deleted"] is True
    assert row["client_id"] is None
    assert row["note_cursor_ts"] == marker["deleted_at"]


@pytest.mark.django_db
def test_deleting_a_note_marks_the_task_it_cascaded_away() -> None:
    """``Task.note`` is ``CASCADE``, so the tasks are deleted with their note and still need
    a marker each — the rows are gone, and that absence is what the marker arm keys on.

    Two tasks on one note, because that is the normal shape and a per-note mechanism that
    kept only the first child would pass a one-task version.
    """
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)
    task = baker.make(Task, client_profile=client, note=note, summary="Follow up")
    other_task = baker.make(Task, client_profile=client, note=note, summary="Also follow up")
    task_pks = {task.pk, other_task.pk}

    note.delete()

    assert Task.objects.filter(pk__in=task_pks).exists() is False

    markers = {
        row["source_id"]: row for row in marker_rows() if row["source_table"] == "public.tasks_task"
    }
    assert set(markers) == task_pks

    rows = {row["task_id"]: row for row in rows_of("client_task")}
    assert set(rows) == task_pks
    assert all(row["is_deleted"] is True for row in rows.values())
    assert all(row["client_id"] is None for row in rows.values())

    marker = markers[other_task.pk]
    row = rows[other_task.pk]
    assert row["task_cursor_ts"] == marker["deleted_at"]


@pytest.mark.django_db
def test_deleting_a_client_marks_the_referral_it_unlinks() -> None:
    """``Referral.client_profile`` is ``SET NULL``: the referral survives the delete, so only
    the scope trigger says it left the view."""
    client = baker.make(ClientProfile, first_name="Dale")
    referral = baker.make(Referral, client_profile=client)
    referral_pk = referral.pk

    client.delete()

    referral.refresh_from_db()
    assert referral.client_profile is None

    (marker,) = [row for row in marker_rows() if row["source_table"] == "public.referrals_referral"]
    assert marker["source_id"] == referral_pk

    (row,) = rows_of("client_referral")
    assert row["referral_id"] == referral_pk
    assert row["is_deleted"] is True
    assert row["client_id"] is None
    assert row["referral_cursor_ts"] == marker["deleted_at"]
