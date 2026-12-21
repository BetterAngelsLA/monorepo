"""Change markers, so every view in ``analytics`` can be synced incrementally.

PostHog's incremental sync re-reads the rows whose cursor column moved. Three things in
this schema are invisible to that:

* **A row that is deleted** stops being returned. No cursor can describe a disappearance,
  so the destination keeps the row forever.
* **A row that leaves a view without being deleted.** ``Task.client_profile`` and
  ``Referral.client_profile`` are ``SET NULL``, so deleting a client unlinks them with a
  plain ``UPDATE`` that never touches ``updated_at``; and ``client_summary`` hides a
  merged profile without deleting it. In both cases the row survives, silently drops out
  of the view, and an incremental sync never hears about it.
* **An aggregate that changes with no write to its own row.** Adding a contact or a phone
  number changes what ``client_summary`` returns while every column on
  ``clients_clientprofile`` stays exactly as it was.

This migration adds the two small tables and the triggers that turn those events into an
ordinary write to a row the views can read.

Delete markers
--------------

``analytics.delete_marker(source_table, source_id, deleted_at)``, written by three trigger
kinds: ``AFTER DELETE``, ``AFTER UPDATE OF client_profile_id`` when it goes to null, and
``AFTER UPDATE OF merged_into_id`` when a profile is merged away.

``deleted_at`` therefore means **"stopped being reportable"**, not "was deleted". For a
task whose client was deleted the task still exists; what ended is its presence in
``client_task``. The column keeps the ``deleted`` vocabulary because that is what
``is_deleted`` says downstream; a ``reason`` column was judged not worth the width.
Recorded so nobody reads ``deleted_at`` as proof the row is gone.

Touch markers
-------------

``analytics.client_profile_touch`` and ``analytics.note_touch``, one row per parent,
upserted by a trigger on each child write. Their job is to give aggregate views a cursor
that moves when the numbers move, without touching the parent row.

**A side table, not a column.** The obvious design is ``touched_at`` on
``clients_clientprofile``, written by the same trigger. It was rejected because
``ClientProfile`` is tracked by ``pghistory``: every such ``UPDATE`` would emit a
``client_profile.update`` event carrying a full field snapshot, once per child write.
That is PHI-heavy noise in an audit table, and it destroys the property ``0001`` relies on
— telling a real edit from a no-op save by comparing consecutive events. A side table
leaves the tracked table alone, keeps dead tuples off it, and locks a row nothing else
writes.

**No backfill.** Absence of a row means "nothing has changed since deploy", and every
reader falls back to the parent's own ``updated_at``, which is non-null by definition.

**Why two trigger shapes.** Child tables that carry a ``client_profile_id`` (contacts,
household members, HMIS profiles, social media profiles, tasks) use one function that
``unnest``s an array of parents, because an ``UPDATE`` can move a row between them and
both summaries go stale. Polymorphic tables (``common_attachment``, ``common_phonenumber``)
carry ``content_type_id`` + ``object_id`` instead, so they get a second function that
resolves the parent by content type. The content-type test lives *inside* the function
because a trigger's ``WHEN`` clause cannot contain a subquery.

**Why ``TG_OP`` branching.** ``OLD`` is unassigned on ``INSERT`` and ``NEW`` on ``DELETE``,
so the branch is not optional — the ``COALESCE(OLD.x, NEW.x)`` shortcut errors on insert.

Trigger, not the alternatives
-----------------------------

A ``deleted_at`` column on the base tables ("soft delete") is the app's own vocabulary for
this, but every queryset, manager, unique constraint, permission check and admin page
would have to start filtering, plus a backfill — an enormous blast radius for a reporting
need. ``pghistory`` already records ``*.remove`` for notes, tasks, referrals, client
profiles and both service-link models, but ``common_attachment`` is not tracked at all,
and those event tables carry full field snapshots, so the analytics schema would start
depending on a PHI copy. CDC is the only native delete-aware mechanism, but it requires
the base tables and a replication slot on production, which would defeat the point of
syncing views instead of tables.

Ids and timestamps only
-----------------------

Nothing here is client information, which is what lets the views keep growing without
widening the privacy surface ``0001`` established. The grant to the warehouse stays
``SELECT`` on a set of projections, and none of them gains a column that needs thinking
about.

**It lives in ``analytics``, beside the views.** A separate schema would put this table
out of reach of a future schema-wide grant, and that was the first draft. It was dropped
deliberately: the destination is a PostHog project we control, these tables carry ids and
timestamps rather than client information, and a second schema is one more thing every
future reader has to know about. So the invariant that ``analytics`` holds nothing but
warehouse-readable projections is knowingly weaker — ``delete_marker`` is in there, and
the warehouse role must not be granted it. Revisit if a grant ever lands on the schema.

Two consequences. No schema is created here: ``0001`` owns ``analytics``, and a reverse
that dropped it would take the views with it. And ``delete_marker`` must not be selected
in the PostHog source — with live queries enabled, a grant on it is a read surface, not a
theoretical one. The two touch tables are internal in the same way: the views read them,
the warehouse does not.

``source_table`` is the physical table name
-------------------------------------------

``TG_TABLE_NAME``/``TG_TABLE_SCHEMA`` report the table the trigger is attached to, and the
views name those same tables in their ``FROM`` clauses, so the writer and the reader agree
on a value neither of them invents — there is no model-to-table mapping to drift. The
dependency is not silent: a rename or a ``db_table`` override would break the view's
``FROM`` loudly, and ``verify_triggers`` below fails the deploy instead.

No ``CHECK`` on ``source_table`` and no enum. A bad value would abort the delete that
produced it — an ``AFTER DELETE`` trigger runs inside the caller's transaction — which is a
worse failure than a wrong analytics row. The realistic failure is a typo on the *reader*
side, and that is what the assertion is for.

One table, not one per entity
-----------------------------

Every table with a delete trigger has a ``bigint`` primary key (``DEFAULT_AUTO_FIELD`` is
``BigAutoField``; the project's ``UUIDField`` keys belong to the import-job models), so a
single ``source_id`` needs no cast. The primary key ``(source_table, source_id)`` makes
``WHERE source_table = ...`` a contiguous range scan, which is all a dedicated table could
offer, and it keeps one function, one retention statement and one reverse behind a single
name.

Known limits
------------

* **Nothing is pruned and nothing is backfilled.** Rows accumulate at one per delete or
  one per parent, which is a rounding error next to the views they annotate. Pruning old
  markers is safe later (the destination already holds the ``is_deleted`` row), but
  nothing needs that today. Both tables start empty, and these views have never been
  synced incrementally, so there are no ghosts to reconcile.
* **Id reuse is the views' problem, not these tables'.** A recycled ``bigserial`` id can
  collide with a marker; the views resolve it in favour of the live row, and only while
  that row is still in the view's population.
* **Neither link view is incremental, so no view reads a marker for these tables.** The
  two link views select those tables directly and stay on full refresh, so a marker for them
  would have no reader — and it could not be interpreted if it had one: `note_update`
  replaces every link on each save, so the `source_id` recorded here is a through-table row
  that no longer exists and whose id never recurs. A future incremental link view needs
  either `note_update` to stop recycling links — then the existing `note_service_link_id`
  key works and a single-id marker is enough — or a key on
  ``(note_id, servicerequest_id)``, and then this list has to grow with a marker that stores
  that pair. Same reasoning for ``notes_servicerequest``, which no view keys on at all.
* **Per-write touch bumps serialise on the touch row.** If bulk imports or same-client
  concurrency ever make that hurt, the replacement is a periodic ``SELECT DISTINCT
  client_profile_id FROM ... WHERE updated_at > watermark`` into the same tables —
  batched, no lock, slightly staler. Nothing reads these tables except the views, so that
  swap is invisible downstream.
"""

from django.db import migrations

# The schema `0001` created and owns; this migration only adds to it.
SCHEMA = "analytics"

# --- delete markers -------------------------------------------------------------------

DELETE_MARKER_TABLE_NAME = "delete_marker"
RECORD_MARKER_FUNCTION_NAME = "record_marker"
DELETE_TRIGGER = "analytics_delete_marker"
SCOPE_TRIGGER = "analytics_scope_marker"
MERGE_TRIGGER = "analytics_merge_marker"

# Physical table names, not model names — the same strings the views use in their `FROM`
# clauses. Adding a view means adding its table here and nothing else.
#
# Rows that can disappear outright. The two service-link tables are absent on purpose:
# their views have no marker arm, and `note_update` recycles every link on each save, so a
# marker here would be an unread row per link per save, keyed on an id nothing can resolve.
DELETE_TRIGGERED_TABLES = (
    "clients_clientprofile",
    "common_attachment",
    "notes_note",
    "referrals_referral",
    "tasks_task",
)

# Rows that can also leave a view while still existing: their `client_profile` FK is
# `SET NULL`, so a deleted client unlinks them without touching `updated_at`.
SCOPE_TRIGGERED_TABLES = (
    "referrals_referral",
    "tasks_task",
)

# The one row that leaves a view by being merged rather than deleted or unlinked.
MERGED_TABLE = "clients_clientprofile"

# --- touch markers --------------------------------------------------------------------

CLIENT_PROFILE_TOUCH_TABLE_NAME = "client_profile_touch"
NOTE_TOUCH_TABLE_NAME = "note_touch"

# Both function names describe the row that gets stamped, not the row the trigger fires on.
# The polymorphic one is handed a `common_attachment`/`common_phonenumber` row and stamps
# its *parent*, so naming it after the content object would describe the input and hide the
# output — including the fact that it is the only writer of `note_touch`.
TOUCH_CLIENT_PROFILE_FUNCTION_NAME = "touch_client_profile"
TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION_NAME = "touch_parent_of_content_object"
CLIENT_PROFILE_TOUCH_TRIGGER = "analytics_touch_client_profile"
PARENT_OF_CONTENT_OBJECT_TOUCH_TRIGGER = "analytics_touch_parent_of_content_object"

# Parent-keyed children: every table whose writes change a `client_summary` count.
CLIENT_CHILD_TABLES = (
    "clients_clientcontact",
    "clients_clienthouseholdmember",
    "clients_hmisprofile",
    "clients_socialmediaprofile",
    "tasks_task",
)

# Polymorphic children: they reach their parent through `content_type_id` + `object_id`
# instead of a `client_profile_id`, so they need the content-type-resolving function rather
# than the array one, and the parent it resolves decides which touch table gets written.
POLYMORPHIC_CHILD_TABLES = (
    "common_attachment",
    "common_phonenumber",
)

# `CREATE TABLE` without `IF NOT EXISTS`: a collision should fail the deploy rather than
# silently adopt a table whose shape this migration does not control.
CREATE_DELETE_MARKER_TABLE = f"""
CREATE TABLE {SCHEMA}.{DELETE_MARKER_TABLE_NAME} (
    source_table text        NOT NULL,
    source_id    bigint      NOT NULL,
    deleted_at   timestamptz NOT NULL,
    PRIMARY KEY (source_table, source_id)
);
"""
DROP_DELETE_MARKER_TABLE = f"DROP TABLE IF EXISTS {SCHEMA}.{DELETE_MARKER_TABLE_NAME};"

# One body serves all three trigger kinds: `OLD.id` is the row's key under a delete, an
# unlink and a merge alike, and `ON CONFLICT` keeps the table at one row per key even if
# an id is reused and marked again — identity here is the key, and the newest move is the
# one that matters.
CREATE_RECORD_MARKER_FUNCTION = f"""
CREATE OR REPLACE FUNCTION {SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO {SCHEMA}.{DELETE_MARKER_TABLE_NAME} (source_table, source_id, deleted_at)
    VALUES (TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME, OLD.id, now())
    ON CONFLICT (source_table, source_id) DO UPDATE SET deleted_at = EXCLUDED.deleted_at;
    RETURN OLD;
END;
$$;
"""
DROP_RECORD_MARKER_FUNCTION = f"DROP FUNCTION IF EXISTS {SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}();"

CREATE_CLIENT_PROFILE_TOUCH_TABLE = f"""
CREATE TABLE {SCHEMA}.{CLIENT_PROFILE_TOUCH_TABLE_NAME} (
    client_profile_id bigint      NOT NULL,
    touched_at        timestamptz NOT NULL,
    PRIMARY KEY (client_profile_id)
);
"""
DROP_CLIENT_PROFILE_TOUCH_TABLE = f"DROP TABLE IF EXISTS {SCHEMA}.{CLIENT_PROFILE_TOUCH_TABLE_NAME};"

CREATE_NOTE_TOUCH_TABLE = f"""
CREATE TABLE {SCHEMA}.{NOTE_TOUCH_TABLE_NAME} (
    note_id    bigint      NOT NULL,
    touched_at timestamptz NOT NULL,
    PRIMARY KEY (note_id)
);
"""
DROP_NOTE_TOUCH_TABLE = f"DROP TABLE IF EXISTS {SCHEMA}.{NOTE_TOUCH_TABLE_NAME};"

CREATE_TOUCH_CLIENT_PROFILE_FUNCTION = f"""
CREATE OR REPLACE FUNCTION {SCHEMA}.{TOUCH_CLIENT_PROFILE_FUNCTION_NAME}() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    parents bigint[];
BEGIN
    -- OLD is unassigned on INSERT and NEW on DELETE, so the branch is not optional.
    IF TG_OP = 'INSERT' THEN
        parents := ARRAY[NEW.client_profile_id];
    ELSIF TG_OP = 'DELETE' THEN
        parents := ARRAY[OLD.client_profile_id];
    ELSE
        parents := ARRAY[OLD.client_profile_id, NEW.client_profile_id];
    END IF;

    INSERT INTO {SCHEMA}.{CLIENT_PROFILE_TOUCH_TABLE_NAME} (client_profile_id, touched_at)
    SELECT DISTINCT parent, now()
    FROM unnest(parents) AS parent
    WHERE parent IS NOT NULL
    ON CONFLICT (client_profile_id) DO UPDATE SET touched_at = EXCLUDED.touched_at;

    RETURN NULL;
END;
$$;
"""
DROP_TOUCH_CLIENT_PROFILE_FUNCTION = f"DROP FUNCTION IF EXISTS {SCHEMA}.{TOUCH_CLIENT_PROFILE_FUNCTION_NAME}();"

CREATE_TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION = f"""
CREATE OR REPLACE FUNCTION {SCHEMA}.{TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION_NAME}() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    content_types bigint[];
    object_ids    bigint[];
BEGIN
    IF TG_OP = 'INSERT' THEN
        content_types := ARRAY[NEW.content_type_id];
        object_ids    := ARRAY[NEW.object_id];
    ELSIF TG_OP = 'DELETE' THEN
        content_types := ARRAY[OLD.content_type_id];
        object_ids    := ARRAY[OLD.object_id];
    ELSE
        content_types := ARRAY[OLD.content_type_id, NEW.content_type_id];
        object_ids    := ARRAY[OLD.object_id, NEW.object_id];
    END IF;

    INSERT INTO {SCHEMA}.{CLIENT_PROFILE_TOUCH_TABLE_NAME} (client_profile_id, touched_at)
    SELECT DISTINCT object_id, now()
    FROM unnest(content_types, object_ids) AS child(content_type_id, object_id)
    WHERE content_type_id = (
        SELECT id FROM django_content_type WHERE app_label = 'clients' AND model = 'clientprofile'
    )
    ON CONFLICT (client_profile_id) DO UPDATE SET touched_at = EXCLUDED.touched_at;

    INSERT INTO {SCHEMA}.{NOTE_TOUCH_TABLE_NAME} (note_id, touched_at)
    SELECT DISTINCT object_id, now()
    FROM unnest(content_types, object_ids) AS child(content_type_id, object_id)
    WHERE content_type_id = (
        SELECT id FROM django_content_type WHERE app_label = 'notes' AND model = 'note'
    )
    ON CONFLICT (note_id) DO UPDATE SET touched_at = EXCLUDED.touched_at;

    RETURN NULL;
END;
$$;
"""
DROP_TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION = (
    f"DROP FUNCTION IF EXISTS {SCHEMA}.{TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION_NAME}();"
)


def _create_delete_trigger(table: str) -> str:
    return f"""
CREATE TRIGGER {DELETE_TRIGGER}
    AFTER DELETE ON public.{table}
    FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}();
"""


def _drop_delete_trigger(table: str) -> str:
    return f"DROP TRIGGER IF EXISTS {DELETE_TRIGGER} ON public.{table};"


def _create_scope_trigger(table: str) -> str:
    return f"""
CREATE TRIGGER {SCOPE_TRIGGER}
    AFTER UPDATE OF client_profile_id ON public.{table}
    FOR EACH ROW
    WHEN (OLD.client_profile_id IS NOT NULL AND NEW.client_profile_id IS NULL)
    EXECUTE FUNCTION {SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}();
"""


def _drop_scope_trigger(table: str) -> str:
    return f"DROP TRIGGER IF EXISTS {SCOPE_TRIGGER} ON public.{table};"


def _create_merge_trigger(table: str) -> str:
    return f"""
CREATE TRIGGER {MERGE_TRIGGER}
    AFTER UPDATE OF merged_into_id ON public.{table}
    FOR EACH ROW
    WHEN (OLD.merged_into_id IS NULL AND NEW.merged_into_id IS NOT NULL)
    EXECUTE FUNCTION {SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}();
"""


def _drop_merge_trigger(table: str) -> str:
    return f"DROP TRIGGER IF EXISTS {MERGE_TRIGGER} ON public.{table};"


def _create_client_touch_trigger(table: str) -> str:
    return f"""
CREATE TRIGGER {CLIENT_PROFILE_TOUCH_TRIGGER}
    AFTER INSERT OR UPDATE OR DELETE ON public.{table}
    FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.{TOUCH_CLIENT_PROFILE_FUNCTION_NAME}();
"""


def _drop_client_touch_trigger(table: str) -> str:
    return f"DROP TRIGGER IF EXISTS {CLIENT_PROFILE_TOUCH_TRIGGER} ON public.{table};"


def _create_parent_of_content_object_touch_trigger(table: str) -> str:
    return f"""
CREATE TRIGGER {PARENT_OF_CONTENT_OBJECT_TOUCH_TRIGGER}
    AFTER INSERT OR UPDATE OR DELETE ON public.{table}
    FOR EACH ROW EXECUTE FUNCTION {SCHEMA}.{TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION_NAME}();
"""


def _drop_parent_of_content_object_touch_trigger(table: str) -> str:
    return f"DROP TRIGGER IF EXISTS {PARENT_OF_CONTENT_OBJECT_TOUCH_TRIGGER} ON public.{table};"


def verify_triggers(apps, schema_editor) -> None:
    """Fail the deploy if any marker trigger is missing, misplaced or bound to the wrong function.

    Catches the failures this design cannot otherwise see: a table renamed, a ``db_table``
    added, a trigger dropped by hand, or a trigger restored against the wrong function.
    Without it the symptom is a ghost row in the warehouse weeks later, with nothing in the
    source to explain it.

    The bound function is checked as well as the table, because a trigger on the right table
    calling the wrong function fails silently: the writes land somewhere else, and the view
    it was meant to move never moves.

    ``tgrelid::regclass::text`` is not used because it omits the schema whenever it is on
    the search path, which would make the assertion depend on the connecting role's
    ``search_path``. The function name is built the same explicit way, from ``pg_proc``.
    """
    expected = {
        DELETE_TRIGGER: {f"public.{table}" for table in DELETE_TRIGGERED_TABLES},
        SCOPE_TRIGGER: {f"public.{table}" for table in SCOPE_TRIGGERED_TABLES},
        MERGE_TRIGGER: {f"public.{MERGED_TABLE}"},
        CLIENT_PROFILE_TOUCH_TRIGGER: {f"public.{table}" for table in CLIENT_CHILD_TABLES},
        PARENT_OF_CONTENT_OBJECT_TOUCH_TRIGGER: {f"public.{table}" for table in POLYMORPHIC_CHILD_TABLES},
    }

    # One trigger name always means one function, so each expected value is a single name.
    expected_functions = {
        DELETE_TRIGGER: f"{SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}",
        SCOPE_TRIGGER: f"{SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}",
        MERGE_TRIGGER: f"{SCHEMA}.{RECORD_MARKER_FUNCTION_NAME}",
        CLIENT_PROFILE_TOUCH_TRIGGER: f"{SCHEMA}.{TOUCH_CLIENT_PROFILE_FUNCTION_NAME}",
        PARENT_OF_CONTENT_OBJECT_TOUCH_TRIGGER: f"{SCHEMA}.{TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION_NAME}",
    }

    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT t.tgname,
                   n.nspname || '.' || c.relname,
                   fn.nspname || '.' || p.proname
            FROM pg_trigger t
            JOIN pg_class c ON c.oid = t.tgrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            JOIN pg_proc p ON p.oid = t.tgfoid
            JOIN pg_namespace fn ON fn.oid = p.pronamespace
            WHERE t.tgname = ANY(%s) AND NOT t.tgisinternal
            """,
            [list(expected)],
        )
        found: dict[str, set[str]] = {}
        found_functions: dict[str, set[str]] = {}
        for name, table, function in cursor.fetchall():
            found.setdefault(name, set()).add(table)
            found_functions.setdefault(name, set()).add(function)

    problems = []
    for name, tables in expected.items():
        actual = found.get(name, set())
        if actual != tables:
            missing = ", ".join(sorted(tables - actual)) or "none"
            unexpected = ", ".join(sorted(actual - tables)) or "none"
            problems.append(f"{name} (missing: {missing}; unexpected: {unexpected})")

    for name, function in expected_functions.items():
        actual = found_functions.get(name, set())
        if actual != {function}:
            bound = ", ".join(sorted(actual)) or "none"
            problems.append(f"{name} (expected function: {function}; bound to: {bound})")

    if problems:
        raise RuntimeError(
            "change markers do not match the expected tables and functions: "
            + "; ".join(problems)
            + ". A renamed table, a new db_table override, or a trigger recreated against "
            "the wrong function is the usual cause."
        )


class Migration(migrations.Migration):
    # The app migrations below are already reachable through `analytics/0002`, but naming
    # them keeps this migration honest about the tables it attaches triggers to rather
    # than inheriting them by accident.
    dependencies = [
        ("analytics", "0002_analytics_client_activity_views"),
        ("clients", "0002_initial"),
        ("common", "0005_backfill_attachment_upload_org"),
        ("contenttypes", "0002_remove_content_type_name"),
        ("notes", "0004_alter_note_team"),
        ("referrals", "0002_initial"),
        ("tasks", "0009_task_hmis_note_id"),
    ]

    operations = [
        # Tables first, then functions, then triggers — so the reverse drops the triggers
        # before the functions they call and the tables those functions write.
        migrations.RunSQL(CREATE_DELETE_MARKER_TABLE, DROP_DELETE_MARKER_TABLE),
        migrations.RunSQL(CREATE_RECORD_MARKER_FUNCTION, DROP_RECORD_MARKER_FUNCTION),
        *[
            migrations.RunSQL(_create_delete_trigger(table), _drop_delete_trigger(table))
            for table in DELETE_TRIGGERED_TABLES
        ],
        *[
            migrations.RunSQL(_create_scope_trigger(table), _drop_scope_trigger(table))
            for table in SCOPE_TRIGGERED_TABLES
        ],
        migrations.RunSQL(_create_merge_trigger(MERGED_TABLE), _drop_merge_trigger(MERGED_TABLE)),
        migrations.RunSQL(CREATE_CLIENT_PROFILE_TOUCH_TABLE, DROP_CLIENT_PROFILE_TOUCH_TABLE),
        migrations.RunSQL(CREATE_NOTE_TOUCH_TABLE, DROP_NOTE_TOUCH_TABLE),
        migrations.RunSQL(CREATE_TOUCH_CLIENT_PROFILE_FUNCTION, DROP_TOUCH_CLIENT_PROFILE_FUNCTION),
        migrations.RunSQL(
            CREATE_TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION,
            DROP_TOUCH_PARENT_OF_CONTENT_OBJECT_FUNCTION,
        ),
        *[
            migrations.RunSQL(
                _create_client_touch_trigger(table),
                _drop_client_touch_trigger(table),
            )
            for table in CLIENT_CHILD_TABLES
        ],
        *[
            migrations.RunSQL(
                _create_parent_of_content_object_touch_trigger(table),
                _drop_parent_of_content_object_touch_trigger(table),
            )
            for table in POLYMORPHIC_CHILD_TABLES
        ],
        migrations.RunPython(verify_triggers, migrations.RunPython.noop),
    ]
