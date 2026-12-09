"""Make the per-entity activity views and ``client_summary`` safe for incremental sync.

``0003`` records changes; this migration makes the views *emit* them. ``client_task``,
``client_document``, ``client_referral`` and ``client_interaction`` gain two columns at the
end, and ``client_summary`` gains the same two for a different reason, explained below.
Nothing else changes:

* ``*_cursor_ts`` — the incremental sync field. ``updated_at`` for a live row (or, in
  ``client_interaction``, the note's touch marker when that is later), the deletion time
  for a delete marker.
* ``is_deleted`` — ``true`` for a delete marker, ``false`` otherwise.

Both are appended rather than woven in, because ``CREATE OR REPLACE VIEW`` can only add
columns at the tail. That also keeps the existing columns' names, order and types
untouched, so the warehouse tables already being synced keep their shape and anything
pointed at them keeps working; only a new sync field and filter have to be configured.

**Why ``*_cursor_ts`` duplicates ``*_updated_at``.** The cursor has to move when a row is
deleted, and ``*_updated_at`` must keep meaning what its name says — a delete-marker row
carrying a delete time in ``task_updated_at`` would be a lie a report writer cannot see.
The duplication is the price of both meanings, and it is only a duplicate on live rows. The
``_ts`` suffix is deliberate: every other timestamp here ends in ``_at``, and the
difference is the point — this one is sync plumbing, not a peer of ``*_updated_at``, so a
later tidy-up should not rename it to match.

**A full outer join, not a union.** The obvious shape is ``UNION ALL`` of a live branch and
a delete-marker branch, which means writing the payload column list twice and casting
fourteen ``NULL``s to exactly the right types — and a typmod mismatch anywhere makes
``CREATE OR REPLACE`` fail. Joining instead means the delete-marker side never lists
payload columns at all: a delete-marker row simply has no live counterpart, so every
payload column comes out ``NULL`` at the correct type, automatically. The one exception is
the key, which is ``coalesce(l.<id>, delete_markers.source_id)`` — on a marker row the live
side is NULL, and a NULL primary key is the single value an upsert cannot tolerate.

**The marker arm is filtered by the live row's presence *in this view*, not by its
existence.** Two things land a row there: it was deleted, or it still exists but has left
the view's population — a task whose client was deleted is unlinked by a ``SET NULL`` that
never touches ``updated_at``, which ``0003`` records as a marker too. So the predicate is
``NOT EXISTS (… AND <scope column> IS NOT NULL)``: the view's own ``WHERE``, negated. That
one rule also covers id reuse — a recycled ``bigserial`` id counts as present only while
the live row belongs here, so the live row wins over its old marker. Where both branches
matched, PostHog would receive two rows with the same primary key and a nondeterministic
upsert.

**Delete-marker rows have no client.** The marker table stores a key and a timestamp, not
attribution, so ``client_id`` is ``NULL`` on a deleted row. Every consumer filters
``is_deleted``, so this is unreachable in practice; it becomes a problem only if someone
wants "which client lost a task", which would need the linkage a delete marker
deliberately does not carry.

**What this migration does not convert.** ``note_provided_service`` and
``note_requested_service`` wait for the app change that stops ``note_update`` from
deleting and recreating every link on each save — until then their ids churn and a
delete marker would mean nothing. ``service_rollup`` stays on full refresh: it has no
primary key and its ``max()``-based column can move backwards, so no forward-only cursor
can describe it, and at a few hundred rows a slow full refresh is cheaper than the
plumbing. It should eventually be replaced by aggregating the link rows in PostHog.

Reverse drops the views; it cannot restore them to their ``0002``/``0001`` shape, which
has fewer columns. Re-applying this migration rebuilds them.
"""

from django.db import migrations

SCHEMA = "analytics"

CLIENT_INTERACTION_VIEW_NAME = "client_interaction"
CLIENT_TASK_VIEW_NAME = "client_task"
CLIENT_DOCUMENT_VIEW_NAME = "client_document"
CLIENT_REFERRAL_VIEW_NAME = "client_referral"
# Created by `0001`; rewritten here so it can be synced incrementally.
CLIENT_SUMMARY_VIEW_NAME = "client_summary"

# Delete markers are recorded per physical table (`0003` writes
# `TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME`), so the `source_table` literals here must
# match that exactly.
CREATE_INTERACTION_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.{CLIENT_INTERACTION_VIEW_NAME} AS
WITH live AS (
    SELECT
        n.client_profile_id AS client_id,
        n.id                AS note_id,
        n.interacted_at     AS note_interacted_at,
        n.created_at        AS note_created_at,
        n.updated_at        AS note_updated_at,
        nullif(btrim(n.purpose), '') IS NOT NULL AS has_purpose,
        n.is_submitted,
        n.organization_id AS note_organization_id,
        n.team_id         AS note_team_id,
        n.location_id IS NOT NULL  AS has_location,
        n.created_by_id IS NOT NULL AS has_creator,
        nullif(btrim(n.public_details), '') IS NOT NULL  AS has_public_details,
        nullif(btrim(n.private_details), '') IS NOT NULL AS has_private_details,
        coalesce(ps.provided_service_count, 0)  AS note_provided_service_count,
        coalesce(rs.requested_service_count, 0) AS note_requested_service_count,
        -- This one does not ride the note's own cursor: attaching a file creates an
        -- `Attachment` and saves nothing else, so `note_updated_at` stays put. `0003`
        -- stamps `note_touch` for exactly that write, and the cursor below reads it.
        coalesce(at.attachment_count, 0)        AS note_document_count
    FROM notes_note n
    LEFT JOIN (
        SELECT note_id, count(*) AS provided_service_count
        FROM notes_note_provided_services
        GROUP BY note_id
    ) ps ON ps.note_id = n.id
    LEFT JOIN (
        SELECT note_id, count(*) AS requested_service_count
        FROM notes_note_requested_services
        GROUP BY note_id
    ) rs ON rs.note_id = n.id
    LEFT JOIN (
        SELECT a.object_id AS note_id, count(*) AS attachment_count
        FROM common_attachment a
        JOIN django_content_type ct ON ct.id = a.content_type_id
        WHERE ct.app_label = 'notes' AND ct.model = 'note'
        GROUP BY a.object_id
    ) at ON at.note_id = n.id
    WHERE n.client_profile_id IS NOT NULL
),
delete_markers AS (
    SELECT d.source_id, d.deleted_at
    FROM {SCHEMA}.delete_marker d
    WHERE d.source_table = 'public.notes_note'
      AND NOT EXISTS (SELECT 1 FROM notes_note n WHERE n.id = d.source_id)
)
SELECT
    l.client_id,
    coalesce(l.note_id, delete_markers.source_id) AS note_id,
    l.note_interacted_at,
    l.note_created_at,
    l.note_updated_at,
    l.has_purpose,
    l.is_submitted,
    l.note_organization_id,
    l.note_team_id,
    l.has_location,
    l.has_creator,
    l.has_public_details,
    l.has_private_details,
    l.note_provided_service_count,
    l.note_requested_service_count,
    l.note_document_count,
    coalesce(delete_markers.deleted_at, greatest(touched.touched_at, l.note_updated_at)) AS note_cursor_ts,
    delete_markers.source_id IS NOT NULL AS is_deleted
FROM live l
LEFT JOIN {SCHEMA}.note_touch touched ON touched.note_id = l.note_id
FULL OUTER JOIN delete_markers ON delete_markers.source_id = l.note_id
"""

CREATE_TASK_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.{CLIENT_TASK_VIEW_NAME} AS
WITH live AS (
    SELECT
        t.client_profile_id AS client_id,
        t.id                AS task_id,
        -- Mirrors `tasks.models.Task.Status`. Rendered as text because a bare `0/1/2` is a
        -- guess for every consumer of the export, and a wrong guess inverts the analysis
        -- without leaving anything in the data to contradict it.
        CASE t.status
            WHEN 0 THEN 'to_do'
            WHEN 1 THEN 'in_progress'
            WHEN 2 THEN 'completed'
        END AS task_status,
        t.assignee_id IS NOT NULL AS is_assigned,
        nullif(btrim(t.summary), '')     IS NOT NULL AS has_summary,
        nullif(btrim(t.description), '') IS NOT NULL AS has_description,
        t.organization_id AS task_organization_id,
        t.team_id         AS task_team_id,
        -- Not a `has_note` flag: a task can hang off an HMIS note instead, and a false
        -- would then read as "no parent" rather than "a parent we did not look for".
        CASE
            WHEN t.note_id IS NOT NULL THEN 'note'
            WHEN nullif(btrim(t.hmis_note_hmis_id), '') IS NOT NULL THEN 'hmis_note'
            ELSE 'standalone'
        END AS task_origin,
        t.created_by_id IS NOT NULL AS has_creator,
        t.created_at AS task_created_at,
        t.updated_at AS task_updated_at
    FROM tasks_task t
    WHERE t.client_profile_id IS NOT NULL
),
delete_markers AS (
    SELECT d.source_id, d.deleted_at
    FROM {SCHEMA}.delete_marker d
    WHERE d.source_table = 'public.tasks_task'
      AND NOT EXISTS (
          SELECT 1 FROM tasks_task t
          WHERE t.id = d.source_id AND t.client_profile_id IS NOT NULL
      )
)
SELECT
    l.client_id,
    coalesce(l.task_id, delete_markers.source_id) AS task_id,
    l.task_status,
    l.is_assigned,
    l.has_summary,
    l.has_description,
    l.task_organization_id,
    l.task_team_id,
    l.task_origin,
    l.has_creator,
    l.task_created_at,
    l.task_updated_at,
    coalesce(delete_markers.deleted_at, l.task_updated_at) AS task_cursor_ts,
    delete_markers.source_id IS NOT NULL AS is_deleted
FROM live l
FULL OUTER JOIN delete_markers ON delete_markers.source_id = l.task_id
"""

CREATE_DOCUMENT_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.{CLIENT_DOCUMENT_VIEW_NAME} AS
WITH live AS (
    SELECT
        a.object_id AS client_id,
        a.id        AS attachment_id,
        a.attachment_type,
        a.namespace AS document_namespace,
        a.mime_type,
        a.upload_org_id AS attachment_organization_id,
        nullif(btrim(a.original_filename), '') IS NOT NULL AS has_original_filename,
        a.uploaded_by_id IS NOT NULL AS has_uploader,
        a.created_at AS document_created_at,
        a.updated_at AS document_updated_at
    FROM common_attachment a
    JOIN django_content_type ct ON ct.id = a.content_type_id
    WHERE ct.app_label = 'clients' AND ct.model = 'clientprofile'
),
delete_markers AS (
    SELECT d.source_id, d.deleted_at
    FROM {SCHEMA}.delete_marker d
    WHERE d.source_table = 'public.common_attachment'
      AND NOT EXISTS (SELECT 1 FROM common_attachment a WHERE a.id = d.source_id)
)
SELECT
    l.client_id,
    coalesce(l.attachment_id, delete_markers.source_id) AS attachment_id,
    l.attachment_type,
    l.document_namespace,
    l.mime_type,
    l.attachment_organization_id,
    l.has_original_filename,
    l.has_uploader,
    l.document_created_at,
    l.document_updated_at,
    coalesce(delete_markers.deleted_at, l.document_updated_at) AS document_cursor_ts,
    delete_markers.source_id IS NOT NULL AS is_deleted
FROM live l
FULL OUTER JOIN delete_markers ON delete_markers.source_id = l.attachment_id
"""

CREATE_REFERRAL_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.{CLIENT_REFERRAL_VIEW_NAME} AS
WITH live AS (
    SELECT
        r.client_profile_id AS client_id,
        r.id                AS referral_id,
        -- Mirrors `referrals.models.Referral.Status`; text for the same reason as
        -- `task_status`. A `CASE` with no `ELSE` yields null for a value this view does not
        -- know about, which is louder than silently exporting a code nobody can read.
        CASE r.status
            WHEN 0 THEN 'pending'
            WHEN 1 THEN 'accepted'
            WHEN 2 THEN 'declined'
        END AS referral_status,
        r.shelter_id,
        r.organization_id AS referral_organization_id,
        nullif(btrim(r.notes), '') IS NOT NULL AS has_referral_notes,
        r.created_by_id IS NOT NULL AS has_creator,
        r.created_at AS referral_created_at,
        r.updated_at AS referral_updated_at
    FROM referrals_referral r
    WHERE r.client_profile_id IS NOT NULL
),
delete_markers AS (
    SELECT d.source_id, d.deleted_at
    FROM {SCHEMA}.delete_marker d
    WHERE d.source_table = 'public.referrals_referral'
      AND NOT EXISTS (
          SELECT 1 FROM referrals_referral r
          WHERE r.id = d.source_id AND r.client_profile_id IS NOT NULL
      )
)
SELECT
    l.client_id,
    coalesce(l.referral_id, delete_markers.source_id) AS referral_id,
    l.referral_status,
    l.shelter_id,
    l.referral_organization_id,
    l.has_referral_notes,
    l.has_creator,
    l.referral_created_at,
    l.referral_updated_at,
    coalesce(delete_markers.deleted_at, l.referral_updated_at) AS referral_cursor_ts,
    delete_markers.source_id IS NOT NULL AS is_deleted
FROM live l
FULL OUTER JOIN delete_markers ON delete_markers.source_id = l.referral_id
"""

# `client_summary` needs the same two columns for a different reason: it has one row per
# client and its numbers are aggregates, so editing a contact, a task, a phone number or an
# attachment changes what the view returns while `clients_clientprofile.updated_at` stays
# put. `0003`'s touch markers are what give it a cursor at all.
#
# **`greatest`, not a second `coalesce`.** There are two live sources — the touch row and
# the profile's own `updated_at` — and taking whichever happens to be non-null would leave
# a row whose cursor sits behind the watermark with no way to catch up: add a contact at
# 10:00, edit the profile at 11:00, and a `coalesce` would still be reporting 10:00. On a
# marker row both are null, so the outer `coalesce` falls through to the deletion time.
#
# The `SELECT l.*` is deliberately not used. `CREATE OR REPLACE VIEW` can only append
# columns, so the first twenty-seven have to match `0001` exactly, in order and type — but
# the key is the one column that cannot come straight from the live side: on a marker row
# there is no live row, so `l.client_id` is null, and a null primary key is the single
# value a warehouse upsert cannot tolerate. It has to be overridden, which means listing
# the payload columns.
CREATE_CLIENT_SUMMARY_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.{CLIENT_SUMMARY_VIEW_NAME} AS
WITH
client_content_type AS (
    SELECT ct.id AS content_type_id
    FROM django_content_type ct
    WHERE ct.app_label = 'clients' AND ct.model = 'clientprofile'
),
task_rollup AS (
    SELECT
        t.client_profile_id AS client_id,
        count(*) AS task_count,
        count(*) FILTER (WHERE t.assignee_id IS NOT NULL) AS task_assigned_count,
        count(*) FILTER (WHERE t.status = 2) AS task_completed_count
    FROM tasks_task t
    WHERE t.client_profile_id IS NOT NULL
    GROUP BY t.client_profile_id
),
phone_rollup AS (
    SELECT pn.object_id AS client_id, count(*) AS phone_number_count
    FROM common_phonenumber pn
    JOIN client_content_type cct ON cct.content_type_id = pn.content_type_id
    GROUP BY pn.object_id
),
document_rollup AS (
    SELECT a.object_id AS client_id, count(*) AS document_count
    FROM common_attachment a
    JOIN client_content_type cct ON cct.content_type_id = a.content_type_id
    GROUP BY a.object_id
),
hmis_rollup AS (
    SELECT h.client_profile_id AS client_id, count(*) AS hmis_profile_count
    FROM clients_hmisprofile h
    GROUP BY h.client_profile_id
),
-- Sub-records are counted, not flagged: the count answers "does this client have an
-- emergency contact" (count > 0) and "how many" in one column, and drilling into the
-- individual contacts is a later iteration rather than a new view now.
contact_rollup AS (
    SELECT c.client_profile_id AS client_id, count(*) AS contact_count
    FROM clients_clientcontact c
    GROUP BY c.client_profile_id
),
-- The one relationship worth its own column: the client profile lists current case
-- managers separately from other contacts, and more than one can be recorded. Counting
-- rather than flagging so the "how many" question does not need a second pass.
case_manager_rollup AS (
    SELECT c.client_profile_id AS client_id, count(*) AS current_case_manager_count
    FROM clients_clientcontact c
    WHERE c.relationship_to_client = 'current_case_manager'
    GROUP BY c.client_profile_id
),
household_member_rollup AS (
    SELECT m.client_profile_id AS client_id, count(*) AS household_member_count
    FROM clients_clienthouseholdmember m
    GROUP BY m.client_profile_id
),
social_media_rollup AS (
    SELECT sm.client_profile_id AS client_id, count(*) AS social_media_profile_count
    FROM clients_socialmediaprofile sm
    GROUP BY sm.client_profile_id
),
live AS (
    SELECT
        -- The internal primary key, not a client identifier: it joins back to
        -- `clients_clientprofile` and `tasks_task`, and a report writer needs that. A hash
        -- of a small sequential integer would obscure nothing while making the join
        -- impossible.
        cp.id AS client_id,
        cp.created_at AS client_created_at,
        -- Raw, and inflated by no-op saves: what counts as a real change is deferred.
        cp.updated_at AS client_last_saved_at,

        cp.date_of_birth IS NOT NULL AS has_date_of_birth,
        nullif(btrim(cp.california_id), '') IS NOT NULL AS has_california_id,
        nullif(btrim(cp.email), '') IS NOT NULL AS has_email,
        (
            nullif(btrim(cp.phone_number), '') IS NOT NULL
            OR coalesce(pn.phone_number_count, 0) > 0
        ) AS has_phone_number,
        nullif(btrim(cp.address), '') IS NOT NULL AS has_address,
        nullif(btrim(cp.mailing_address), '') IS NOT NULL AS has_mailing_address,
        nullif(btrim(cp.race), '') IS NOT NULL AS has_race,
        nullif(btrim(cp.veteran_status), '') IS NOT NULL AS has_veteran_status,
        nullif(btrim(cp.living_situation), '') IS NOT NULL AS has_living_situation,
        nullif(btrim(cp.marital_status), '') IS NOT NULL AS has_marital_status,
        nullif(btrim(cp.gender), '') IS NOT NULL AS has_gender,
        (
            nullif(btrim(cp.pronouns), '') IS NOT NULL
            OR nullif(btrim(cp.pronouns_other), '') IS NOT NULL
        ) AS has_pronouns,
        nullif(btrim(cp.preferred_language), '') IS NOT NULL AS has_preferred_language,
        nullif(btrim(cp.important_notes), '') IS NOT NULL AS has_important_notes,
        nullif(btrim(cp.profile_photo), '') IS NOT NULL AS has_profile_photo,
        coalesce(h.hmis_profile_count, 0) > 0 AS has_hmis_profile,
        coalesce(d.document_count, 0) AS client_document_count,

        coalesce(c.contact_count, 0) AS contact_count,
        coalesce(cm.current_case_manager_count, 0) AS current_case_manager_count,
        coalesce(m.household_member_count, 0) AS household_member_count,
        coalesce(sm.social_media_profile_count, 0) AS social_media_profile_count,

        coalesce(t.task_count, 0) AS client_task_count,
        coalesce(t.task_assigned_count, 0) AS client_task_assigned_count,
        coalesce(t.task_completed_count, 0) AS client_task_completed_count
    FROM clients_clientprofile cp
    LEFT JOIN task_rollup t ON t.client_id = cp.id
    LEFT JOIN phone_rollup pn ON pn.client_id = cp.id
    LEFT JOIN document_rollup d ON d.client_id = cp.id
    LEFT JOIN hmis_rollup h ON h.client_id = cp.id
    LEFT JOIN contact_rollup c ON c.client_id = cp.id
    LEFT JOIN case_manager_rollup cm ON cm.client_id = cp.id
    LEFT JOIN household_member_rollup m ON m.client_id = cp.id
    LEFT JOIN social_media_rollup sm ON sm.client_id = cp.id
    -- Merged profiles are hidden by `ClientProfileManager`, so a view that kept them would
    -- disagree with every count the product reports. This is also the predicate the marker
    -- arm below negates: a merge leaves the row in place, so `0003` records it as a marker.
    WHERE cp.merged_into_id IS NULL
),
delete_markers AS (
    SELECT d.source_id, d.deleted_at
    FROM {SCHEMA}.delete_marker d
    WHERE d.source_table = 'public.clients_clientprofile'
      AND NOT EXISTS (
          SELECT 1 FROM clients_clientprofile cp
          WHERE cp.id = d.source_id AND cp.merged_into_id IS NULL
      )
)
SELECT
    coalesce(l.client_id, delete_markers.source_id) AS client_id,
    l.client_created_at,
    l.client_last_saved_at,
    l.has_date_of_birth,
    l.has_california_id,
    l.has_email,
    l.has_phone_number,
    l.has_address,
    l.has_mailing_address,
    l.has_race,
    l.has_veteran_status,
    l.has_living_situation,
    l.has_marital_status,
    l.has_gender,
    l.has_pronouns,
    l.has_preferred_language,
    l.has_important_notes,
    l.has_profile_photo,
    l.has_hmis_profile,
    l.client_document_count,
    l.contact_count,
    l.current_case_manager_count,
    l.household_member_count,
    l.social_media_profile_count,
    l.client_task_count,
    l.client_task_assigned_count,
    l.client_task_completed_count,
    coalesce(delete_markers.deleted_at, greatest(touched.touched_at, l.client_last_saved_at)) AS client_cursor_ts,
    delete_markers.source_id IS NOT NULL AS is_deleted
FROM live l
LEFT JOIN {SCHEMA}.client_profile_touch touched ON touched.client_profile_id = l.client_id
FULL OUTER JOIN delete_markers ON delete_markers.source_id = l.client_id
"""


class Migration(migrations.Migration):
    dependencies = [
        ("analytics", "0003_analytics_change_markers"),
    ]

    operations = [
        migrations.RunSQL(
            statement,
            f"DROP VIEW IF EXISTS {SCHEMA}.{view};",
        )
        for view, statement in (
            (CLIENT_INTERACTION_VIEW_NAME, CREATE_INTERACTION_VIEW),
            (CLIENT_TASK_VIEW_NAME, CREATE_TASK_VIEW),
            (CLIENT_DOCUMENT_VIEW_NAME, CREATE_DOCUMENT_VIEW),
            (CLIENT_REFERRAL_VIEW_NAME, CREATE_REFERRAL_VIEW),
            (CLIENT_SUMMARY_VIEW_NAME, CREATE_CLIENT_SUMMARY_VIEW),
        )
    ]
