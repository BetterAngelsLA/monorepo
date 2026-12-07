"""Client activity views: interactions, their services, tasks, documents, referrals.

Read-only projections over existing tables. No view here joins ``client_summary``, but
most share its ``client_id`` key, which is what makes that the client dimension a consumer
joins them to. Membership is decided per view rather than by one rule: the client column
of the entity's own table for notes, tasks and referrals; the *note's* client column for
the two service-link views (the service request's own FK is the one we refuse to trust);
the generic relation's content type for client documents; and no filter at all for
``service_rollup``, which is an organization total and has no ``client_id`` column.
Nothing is copied, refreshed, or scheduled — each is a live view, so the daily-freshness
requirement is met by the database rather than by a pipeline we operate.

**Grains.** One row per entity, not per client:

* ``client_interaction`` — one row per ``Note`` with a client.
* ``note_provided_service`` — one row per provided-service link on a note with a client.
* ``note_requested_service`` — one row per requested-service link on a note with a client.
* ``service_rollup`` — one row per (organization × service × direction). ``service_label``
  is unique within an organization by constraint, so that is one row per catalogue
  service; the category is grouped too but adds no rows, because a service has exactly
  one category. A link whose service request has no service has no label, so those links
  collapse into one null-labelled row per organization and direction.
* ``client_task`` — one row per ``Task`` with a client.
* ``client_document`` — one row per client ``Attachment``.
* ``client_referral`` — one row per ``Referral`` with a client.

Per-entity rows rather than pre-aggregated columns because the questions that get asked
next are time-series and sliced ("interactions per month", "tasks by status"), and a
count column cannot answer those. ``client_summary`` keeps its own counts for
the single-number questions; the duplication is deliberate.

**Service requests have no view of their own.** An SR reaches a client through a *note*;
its own ``client_profile`` is usually null (only some creation paths set it). The two
service-link views are therefore the service-request source, and they are keyed by the
link — a client-per-request view would need ``COALESCE(sr.client_profile_id,
note.client_profile_id)``, a composite key, and no cursor, to reproduce data these views
already carry.

**No status on the links.** ``ServiceRequest.status`` is fixed at creation by direction
(provided → completed, requested → to-do) and never transitions, so it would restate
``note_service_direction``.

**A ``has_*`` flag appears only where the value itself is withheld.** Free text gets a flag
because the text never leaves the database; an id that is not published gets one because
there is nothing else to test. Where the value is exposed in the same row, a flag would be
duplication that can drift, so ``team_id``, ``shelter_id`` and ``service_label`` stand
alone. ``has_summary`` on a task is always true today and is kept
anyway: it is a presence surface, so it keeps its meaning if the constraint is ever
relaxed. ``task_status`` and ``referral_status`` come from non-null enum fields and
``attachment_type`` is a ``TextChoicesField``, so their absence is impossible and the value
is the information. ``document_namespace`` is the exception: a nullable ``CharField`` that
the upload path fills from ``ClientDocumentNamespaceEnum``. ``task_origin`` replaces the flag a
task's parent would otherwise need — a task can belong to a note or to an HMIS note, and a
boolean would report the second case as "no parent".

**Codes ship as labels, never as ints.** ``Task.Status`` and ``Referral.Status`` are
``IntegerChoicesField``s, so a naive view would export ``0/1/2`` and leave every consumer
to guess the mapping — a guess that inverts an entire analysis when it is wrong, with
nothing in the data to contradict it. Both are rendered to text here (``task_origin``
already did this for its three-way parent kind). Same rule for anything added later: if a
value needs a legend to be read, the legend belongs in the value.

**A stable id sits next to every free-text grouping key.** ``service_label`` is
authored by each organization, so it groups by spelling and changes retroactively when
someone renames the service; ``service_id`` is what a count or a join should use. The two
are different questions — read the label, count the id — so both are exported.

**Timestamps and counts carry their entity.** ``created_at``/``updated_at`` are prefixed
(``task_created_at``, ``referral_updated_at``) because these views get joined to each
other, where two bare ``created_at`` columns mean two different things. Counts carry their
grain for the same reason: ``client_task_count`` on the summary, ``note_provided_service_count``
and ``note_document_count`` here, so summing the wrong one across a join is a mistake the
name argues against. ``service_use_count`` in the rollup counts *links* — a service recorded
on a note — so one service request attached to three notes counts three times there.

**Documents and attachments are two words for one table.** ``client_document_count`` and
``client_document`` count ``common_attachment`` rows owned by the client;
``note_document_count`` counts the rows owned by a note. The split is the generic
relation's content type, and the names now say which side of it a row is on — which is why
the note-side count stopped being called ``note_attachment_count``.

**What is deliberately not exposed.** Free text never leaves the database: note
``purpose``, ``public_details`` and ``private_details``, task ``summary`` and
``description``, referral ``notes`` — only their presence. Note ``purpose`` is a
``CharField``, but the app captures it from a free-text input rather than a picker, so it
is treated as free text however catalogue-like its values look. Note ``location_id`` is
reduced to a flag: a service location plus a timestamp is close enough to an address to be
worth avoiding. Uploaded filenames are reduced to a flag for the same reason.

**Service labels are organization-authored text**, not a fixed enum, so they are the one
field here whose content we do not fully control. They read like catalogue entries
("Tarp", "Book") and carry no client information in practice, but an organization could
type anything into one. Worth a look at the distinct values before the first export.

Notes with no client, and tasks linked only to an HMIS profile, are excluded: there is no
``client_id`` to key them by, so they cannot be joined to the rest. Client documents and
referrals follow the same rule — an attachment whose content type is not a client profile,
and a referral with a null client, are dropped too. ``service_rollup`` is the exception: it
keeps those links so the organization totals are complete, which is why its counts run
ahead of the two link views' row counts.

**Every view exposes a stable key.** ``note_id``, ``task_id``, ``attachment_id`` and
``referral_id`` are their tables' own primary keys; ``client_summary`` uses ``client_id``;
the two service-link views use ``note_service_link_id``. Postgres reports no primary key
for a view, so a sync tool cannot dedupe or upsert on one unless a column exists that it
can be told to trust. ``service_rollup`` is the exception: it has no key because
it is an aggregate small enough to re-read in full.

``note_service_link_id`` is unique **within** each of the two link views, which is all a
per-table sync needs. Across a union of them it is not: the two through-tables have
independent id sequences, both starting at 1, so identity there is the pair with
``note_service_direction``. Anyone unioning the two should count or join on the pair — a
`count(DISTINCT note_service_link_id)` over the union undercounts — or read
``service_use_count`` from the rollup instead.

**The service links are split in two, and are insert-only.** ``provided_services`` and
``requested_services`` are separate through-tables with separate ``id`` sequences, so one
view over both could not be incrementally synced on a single watermark — id 500 in one arm
says nothing about the other. One view per table gives each its own cursor.

The cost of that is append-only semantics: a link's ``id`` increases when it is created,
but removing a service deletes the row and leaves no higher id to sync, so a downstream
copy keeps it and counts from these two views can only overstate. That is an accepted
trade — re-reading the full table daily is prohibitive — and ``service_rollup``
exists to give counts that survive deletion: it aggregates from the through-tables, so it
is always current, and it is small enough to refresh as often as you like. Track the drift
by comparing ``count(*)`` on a link view against that view's synced row count, never
against ``service_rollup``: the rollup keeps links on notes with no client, so the two
differ by that population even with no deletions at all.
"""

from django.db import migrations

# Created by `0001`; every view below lands in it.
SCHEMA = "analytics"

CREATE_INTERACTION_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.client_interaction AS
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
"""

# One view per through-table so each has its own `note_service_link_id` cursor. A consumer that wants
# both directions unions them at query time, which costs nothing at sync time.
#
# `note_service_direction` is a constant within each view — "provided" in the first, "requested" in the
# second — and stays anyway. The two views have identical column order, so without it a positional
# `SELECT * FROM a UNION ALL SELECT * FROM b` silently merges the two directions and a
# `GROUP BY service_label` returns one number that means neither. It is also half of the composite
# identity, `(note_service_link_id, note_service_direction)`, which is only meaningful if both halves
# are selected. Dropping it would move the "add the literal yourself" burden to every union site, where
# forgetting it produces a plausible wrong number rather than an error.
CREATE_PROVIDED_SERVICE_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.note_provided_service AS
SELECT
    link.id             AS note_service_link_id,
    'provided'          AS note_service_direction,
    n.client_profile_id AS client_id,
    n.id                AS note_id,
    sr.id               AS service_request_id,
    sr.service_id       AS service_id,
    s.label             AS service_label,
    s.organization_id   AS service_organization_id,
    n.organization_id AS note_organization_id,
    n.interacted_at   AS note_interacted_at
FROM notes_note_provided_services link
JOIN notes_note n ON n.id = link.note_id
JOIN notes_servicerequest sr ON sr.id = link.servicerequest_id
LEFT JOIN notes_organizationservice s ON s.id = sr.service_id
WHERE n.client_profile_id IS NOT NULL
"""

CREATE_REQUESTED_SERVICE_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.note_requested_service AS
SELECT
    link.id             AS note_service_link_id,
    'requested'         AS note_service_direction,
    n.client_profile_id AS client_id,
    n.id                AS note_id,
    sr.id               AS service_request_id,
    sr.service_id       AS service_id,
    s.label             AS service_label,
    s.organization_id   AS service_organization_id,
    n.organization_id AS note_organization_id,
    n.interacted_at   AS note_interacted_at
FROM notes_note_requested_services link
JOIN notes_note n ON n.id = link.note_id
JOIN notes_servicerequest sr ON sr.id = link.servicerequest_id
LEFT JOIN notes_organizationservice s ON s.id = sr.service_id
WHERE n.client_profile_id IS NOT NULL
"""

# The delete-correct answer. Aggregates straight from the through-tables, so a removed
# service stops being counted; the grain keeps it to hundreds of rows, and no client filter
# keeps the organization totals complete.
CREATE_SERVICE_ROLLUP_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.service_rollup AS
SELECT
    x.organization_id AS note_organization_id,
    x.service_category,
    x.service_label,
    x.note_service_direction,
    count(*)                    AS service_use_count,
    count(DISTINCT x.client_id) AS distinct_client_count,
    count(DISTINCT x.note_id)   AS distinct_note_count,
    max(x.interacted_at)        AS last_used_at
FROM (
    SELECT
        n.organization_id,
        sc.name AS service_category,
        s.label AS service_label,
        'provided' AS note_service_direction,
        n.client_profile_id AS client_id,
        n.id AS note_id,
        n.interacted_at
    FROM notes_note_provided_services link
    JOIN notes_note n ON n.id = link.note_id
    JOIN notes_servicerequest sr ON sr.id = link.servicerequest_id
    LEFT JOIN notes_organizationservice s ON s.id = sr.service_id
    LEFT JOIN notes_organizationservicecategory sc ON sc.id = s.category_id

    UNION ALL

    SELECT
        n.organization_id,
        sc.name,
        s.label,
        'requested',
        n.client_profile_id,
        n.id,
        n.interacted_at
    FROM notes_note_requested_services link
    JOIN notes_note n ON n.id = link.note_id
    JOIN notes_servicerequest sr ON sr.id = link.servicerequest_id
    LEFT JOIN notes_organizationservice s ON s.id = sr.service_id
    LEFT JOIN notes_organizationservicecategory sc ON sc.id = s.category_id
) x
GROUP BY x.organization_id, x.service_category, x.service_label, x.note_service_direction
"""

CREATE_TASK_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.client_task AS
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
"""

CREATE_DOCUMENT_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.client_document AS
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
"""

CREATE_REFERRAL_VIEW = f"""
CREATE OR REPLACE VIEW {SCHEMA}.client_referral AS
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
"""


class Migration(migrations.Migration):
    # `analytics/0001` already pins clients, common, notes, tasks and contenttypes; only
    # referrals is new here, so it is the one dependency that is not already implied.
    # `tasks/0009` is pinned explicitly: `client_task` reads `hmis_note_hmis_id`, which
    # that migration introduces.
    dependencies = [
        ("analytics", "0001_analytics_client_summary_view"),
        ("referrals", "0002_initial"),
        ("tasks", "0009_task_hmis_note_id"),
    ]

    operations = [
        migrations.RunSQL(
            statement,
            f"DROP VIEW IF EXISTS {SCHEMA}.{view};",
        )
        for view, statement in (
            ("client_interaction", CREATE_INTERACTION_VIEW),
            ("note_provided_service", CREATE_PROVIDED_SERVICE_VIEW),
            ("note_requested_service", CREATE_REQUESTED_SERVICE_VIEW),
            ("service_rollup", CREATE_SERVICE_ROLLUP_VIEW),
            ("client_task", CREATE_TASK_VIEW),
            ("client_document", CREATE_DOCUMENT_VIEW),
            ("client_referral", CREATE_REFERRAL_VIEW),
        )
    ]
