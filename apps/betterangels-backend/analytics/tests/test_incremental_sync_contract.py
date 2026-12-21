"""Contract tests for incremental sync that the current implementation does not meet.

Every test here is marked ``xfail(strict=True)``: the suite stays green while the gaps are open,
and each docstring names the gap, what it costs a consumer, and the change that makes the test
pass. ``strict`` is what keeps the markers honest — fixing an issue turns its xfail into a
failure, so the marker gets deleted instead of rotting in place. Run them alone (the repo sets
``--reuse-db``, so a run that changes a migration needs ``--create-db``):

    pytest analytics/tests/test_incremental_sync_contract.py

All of them encode one contract: **once a consumer has synced a row, anything that changes how
that row reads has to come back with a later cursor.** Reading the view directly proves
nothing here — a live query always shows the new value. What decides whether the destination
ever learns about a change is the cursor, so every test takes the cursor a consumer already
holds as a watermark and asks the view what the next incremental run would fetch.
"""

import importlib
import types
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
from notes.services import service_request_delete
from tasks.models import Task


def rows_of(view: str) -> list[dict[str, object]]:
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT * FROM analytics.{view}")
        columns = [column[0] for column in cursor.description or ()]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]


def synced_since(view: str, cursor_column: str, watermark: datetime) -> list[dict[str, object]]:
    """The rows an incremental sync holding ``watermark`` would fetch on its next run."""
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT * FROM analytics.{view} WHERE {cursor_column} > %s", [watermark])
        columns = [column[0] for column in cursor.description or ()]
        return [dict(zip(columns, row)) for row in cursor.fetchall()]


def synced_row(view: str, key_column: str, key: object) -> dict[str, object] | None:
    """What the destination currently holds for ``key`` after a full sync."""
    for row in rows_of(view):
        if row[key_column] == key:
            return row
    return None


# --- the two service counts move with no cursor of their own ----------------------------------


@pytest.mark.xfail(strict=True, reason="the two service-link tables have no note_touch marker")
@pytest.mark.parametrize(
    ("attribute", "count_column"),
    [
        ("provided_services", "note_provided_service_count"),
        ("requested_services", "note_requested_service_count"),
    ],
)
@pytest.mark.django_db
def test_adding_a_service_moves_the_interaction_cursor(attribute: str, count_column: str) -> None:
    """`client_interaction` exports both link counts, and no marker covers the links.

    0004 justifies `note_touch` on the grounds that "attaching a file creates an `Attachment`
    and saves nothing else" (0004:96). The same is true of `note.provided_services.add(...)`,
    which is exactly what `note_service_request_create` does at `notes/services.py:308` — and
    from `create_note_service_request`, the standalone mutation, the note is never saved, so
    `note_updated_at` stays put and there is no touch marker either.

    The count therefore changes while the cursor does not, and the synced copy keeps the old
    number until someone happens to edit the note.

    Fix: a `note_touch` trigger on `notes_note_provided_services` and
    `notes_note_requested_services`. Both carry a `note_id`, so the existing table and the
    existing `greatest(touched_at, note_updated_at)` cursor already fit — no view change.

    The note's `updated_at` is backdated so the assertion tests the cursor arithmetic and not
    the accident of both timestamps landing in the same test transaction.
    """
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)
    Note.objects.filter(pk=note.pk).update(updated_at=timezone.now() - timedelta(hours=2))

    before = rows_of("client_interaction")[0]
    watermark = before["note_cursor_ts"]
    assert isinstance(watermark, datetime)

    catalogue = baker.make(OrganizationService, organization=org, label="Tarp")
    service_request = baker.make(ServiceRequest, service=catalogue, client_profile=client)
    getattr(note, attribute).add(service_request)

    fetched = synced_since("client_interaction", "note_cursor_ts", watermark)
    assert fetched, (
        f"client_interaction.{count_column} went from {before[count_column]} to "
        f"{rows_of('client_interaction')[0][count_column]} but note_cursor_ts did not advance, so "
        "an incremental sync never re-reads the row and the count stays stale in the warehouse"
    )
    assert fetched[0][count_column] == 1


@pytest.mark.xfail(strict=True, reason="delete_service_request removes links without saving the note")
@pytest.mark.django_db
def test_removing_a_service_moves_the_interaction_cursor() -> None:
    """`delete_service_request` deletes the `ServiceRequest` and never saves the note.

    `notes/schema.py:239` calls `service_request_delete`, which at `notes/services.py:271` only
    calls `.delete()`; the through-row removal cascades from there. So the same
    cursor-without-a-count problem as the add path, in the direction that silently overstates
    a service number instead of understating it.

    Fix: the same `note_touch` triggers on the two through tables.
    """
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)
    catalogue = baker.make(OrganizationService, organization=org, label="Tarp")
    service_request = baker.make(ServiceRequest, service=catalogue, client_profile=client)
    note.provided_services.add(service_request)
    Note.objects.filter(pk=note.pk).update(updated_at=timezone.now() - timedelta(hours=2))

    before = rows_of("client_interaction")[0]
    assert before["note_provided_service_count"] == 1
    watermark = before["note_cursor_ts"]
    assert isinstance(watermark, datetime)

    service_request_delete(service_request=service_request)

    fetched = synced_since("client_interaction", "note_cursor_ts", watermark)
    assert fetched, (
        "note_provided_service_count dropped to 0 but note_cursor_ts did not advance, so the "
        "warehouse keeps counting the removed service"
    )
    assert fetched[0]["note_provided_service_count"] == 0


# --- the marker's timestamp is the transaction start, not the delete --------------------------


@pytest.mark.xfail(strict=True, reason="record_marker stamps now(), the transaction start")
@pytest.mark.django_db
def test_a_delete_marker_is_visible_to_a_sync_that_already_saw_the_row() -> None:
    """The marker's cursor is `now()`, which is `transaction_timestamp()` (0003:238).

    Every `*_updated_at`, by contrast, is written by the application mid-transaction. So when a
    row is written and later marked in a transaction that outlives the sync's lookback — a bulk
    import, a data migration, a long task — the marker's cursor lands *before* the watermark and
    `WHERE cursor > watermark` never returns it. The deletion is then lost permanently, because
    nothing ever re-reads that key.

    Narrower reproductions: any row created and deleted inside one transaction, and any skew
    where the application clock runs ahead of the database's.

    Fix: `clock_timestamp()` instead of `now()` in `record_marker`, `touch_client_profile` and
    `touch_parent_of_content_object`. Nothing else depends on the value being the transaction
    clock, and a marker can never be "too early" for a reader that has not committed yet.
    """
    client = baker.make(ClientProfile, first_name="Dale")
    task = baker.make(Task, client_profile=client, summary="Follow up")

    (before,) = rows_of("client_task")
    assert before["is_deleted"] is False
    watermark = before["task_cursor_ts"]
    assert isinstance(watermark, datetime)

    task.delete()

    fetched = synced_since("client_task", "task_cursor_ts", watermark)
    assert fetched, (
        "the task was deleted after a consumer had synced it at "
        f"{watermark}, but its marker carries an earlier timestamp, so the deletion is invisible "
        "to the next incremental run"
    )
    assert fetched[0]["is_deleted"] is True


# --- an attachment that leaves the client content type is dropped with no trace ----------------


@pytest.mark.xfail(strict=True, reason="the client_document marker arm tests existence, not membership")
@pytest.mark.django_db
def test_re_pointing_an_attachment_does_not_drop_it_without_a_trace() -> None:
    """The `client_document` marker arm tests existence, not membership of the view.

    0004:35-43 states the rule these views follow: the marker arm is the view's own `WHERE`,
    negated. `client_document`'s arm instead asks only whether the attachment still exists
    (0004:231-232), so an attachment whose content type moves away from `clients.clientprofile`
    — a live row that has left the population without being deleted — disappears from the view
    with no marker. The destination keeps it forever, attributed to the client, with no
    `is_deleted` and no way to tell it is stale.

    Fix: either a trigger that marks the *old* content type on a change (the GFK equivalent of
    the `AFTER UPDATE OF client_profile_id` scope trigger), or a marker arm that distinguishes
    "deleted" from "moved out" for attachments. The first keeps the rule in 0004 true.

    Lowest priority of the set: nothing in the app re-points an attachment today, so this is a
    latent hole rather than an active one.
    """
    org = baker.make(Organization)
    client = baker.make(ClientProfile, first_name="Dale")
    note = baker.make(Note, client_profile=client, organization=org)
    attachment = baker.make(
        Attachment,
        content_type=ContentType.objects.get_for_model(ClientProfile),
        object_id=client.pk,
        mime_type="application/pdf",
    )
    (before,) = rows_of("client_document")

    attachment.content_type = ContentType.objects.get_for_model(Note)
    attachment.object_id = note.pk
    attachment.save()

    still_there = synced_row("client_document", "attachment_id", before["attachment_id"])
    assert still_there is not None, (
        "the attachment left client_document without being deleted and without an is_deleted "
        "row, so an incremental sync never learns it is gone"
    )


# --- the deploy-time trigger check cannot see a disabled trigger -------------------------------


@pytest.mark.xfail(strict=True, reason="verify_triggers does not check tgenabled")
@pytest.mark.django_db
def test_trigger_verification_rejects_a_disabled_trigger() -> None:
    """`verify_triggers` checks name, table and function, but not `tgenabled`.

    A restore or import run with `pg_restore --disable-triggers`, or any session with
    `session_replication_role = replica`, leaves every marker trigger present, correctly bound
    and completely inert. The check passes, the deploy is declared good, and the markers stop
    for every write that follows — the exact failure the check exists to prevent, since its
    symptom is a warehouse ghost weeks later with nothing in the source to explain it.

    Fix: add `AND t.tgenabled = 'O'` to the query in `verify_triggers` and let the existing
    set comparison report the missing table.
    """
    migrations_0003 = importlib.import_module("analytics.migrations.0003_analytics_change_markers")
    schema_editor = types.SimpleNamespace(connection=connection)

    with connection.cursor() as cursor:
        cursor.execute("ALTER TABLE tasks_task DISABLE TRIGGER analytics_touch_client_profile")

    try:
        with pytest.raises(RuntimeError, match="change markers"):
            migrations_0003.verify_triggers(None, schema_editor)
    finally:
        with connection.cursor() as cursor:
            cursor.execute("ALTER TABLE tasks_task ENABLE TRIGGER analytics_touch_client_profile")
