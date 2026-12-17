"""Grant the warehouse role the eight views, and take back the marker tables.

``analytics`` holds the eight projections an external consumer reads, plus the marker
tables ``0003`` writes. The markers hold only ids and timestamps — no client information —
so this is not a PHI boundary. It is a boundary against *inference*: ``delete_marker``
joined to the already-synced ``client_interaction`` rows reconstructs "note N for client X
was deleted at T", which the eight views deliberately do not expose.

**Why the role is not created here.** A password cannot live in a migration: it would be in
git history, identical in every environment, and the role does not exist in CI or the test
database at all. Credentials belong to the environment; the privileges belong here.

**Why an explicit list rather than ``ALL TABLES``.** ``ALL TABLES`` is exactly what grants
the marker tables, and ``ALTER DEFAULT PRIVILEGES`` is worse — it grants every table
created later, with nobody deciding to. Both are one line shorter and neither can be
reviewed. So: list the views.

**The ``REVOKE``s undo a hand-run ``ALL TABLES`` grant**, not a re-run guard: migrations run
once. The default-ACL statement removes the matching ``ALTER DEFAULT PRIVILEGES`` if one
exists, and the ops notes below say not to create one.

**Skipped when the role is absent**, which is every environment except dev and production.
Nothing here needs an environment check: CI and the test database simply have no
``posthog`` role.

The steps that cannot be in a migration, because they are per-environment:

1. ``CREATE ROLE posthog WITH LOGIN PASSWORD '<secret>' NOSUPERUSER NOCREATEDB
   NOCREATEROLE NOINHERIT;`` — secret from the secret manager, never from git. Create it
   *before* ``migrate``: a role created afterwards gets neither the grant nor the revoke,
   because this migration has already been recorded. Rotation is
   ``ALTER ROLE posthog PASSWORD '<secret>'``.
2. Connectivity: a ``pg_hba`` entry, TLS (sources created after 2026-02-18 require it), and
   PostHog's egress addresses allowed. Private ranges are unreachable — an SSH tunnel is the
   answer if the database is not public.
3. In the PostHog source, select only the eight views. The grant is the real boundary; the
   source's table list is a second, weaker one.
4. Per-view primary key, ``*_cursor_ts`` as the sync field, a 1h lookback, a billing limit.
5. Verify the boundary after ``migrate``. This migration runs once and nothing re-asserts
   it, so a grant or a default privilege added later is never taken back. The first query
   must return ``false`` in every row, the second no rows at all::

       SELECT t, has_table_privilege(
                  'posthog', 'analytics.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'
              ) AS any_privilege
       FROM unnest(ARRAY['delete_marker', 'client_profile_touch', 'note_touch']) AS t;

       SELECT d.defaclobjtype, d.defaclacl
       FROM pg_default_acl d
       JOIN pg_namespace n ON n.oid = d.defaclnamespace
       WHERE n.nspname = 'analytics' AND d.defaclacl::text LIKE '%posthog=%';

Reverse revokes what the forward granted. It cannot restore a hand-run grant it never
knew about — including SELECT on the marker tables, which the forward direction removes.
"""

from django.db import migrations

SCHEMA = "analytics"
WAREHOUSE_ROLE = "posthog"

# The contract: the eight projections, never a table.
GRANTED_VIEWS = (
    "client_summary",
    "client_interaction",
    "client_task",
    "client_document",
    "client_referral",
    "note_provided_service",
    "note_requested_service",
    "service_rollup",
)

# Read by the views; not meant to be readable by the warehouse.
INTERNAL_TABLES = (
    "delete_marker",
    "client_profile_touch",
    "note_touch",
)

_GRANT_LIST = ", ".join(f"{SCHEMA}.{view}" for view in GRANTED_VIEWS)
_INTERNAL_LIST = ", ".join(f"{SCHEMA}.{table}" for table in INTERNAL_TABLES)

# Default ACLs apply to tables created later, so `REVOKE` on existing tables misses them.
# `current_user` because the ACL is keyed to the *creating* role; `%I` because a role name is
# an identifier, not a bind parameter.
_DROP_DEFAULT_ACL = f"""
    EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA {SCHEMA} REVOKE ALL ON TABLES FROM {WAREHOUSE_ROLE}',
        current_user
    );
"""

# The forward direction: one block, applied in this order for a reason. The grant names the
# eight views explicitly, so it fails loudly if one is missing rather than silently
# granting whatever happens to be in the schema. The revoke then takes back the marker
# tables a hand-run `ALL TABLES` may have granted. The default-ACL statement is last
# because it governs tables that do not exist yet. Nothing runs when the role is absent.
GRANT_VIEWS = f"""
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{WAREHOUSE_ROLE}') THEN
        RETURN;
    END IF;

    GRANT USAGE ON SCHEMA {SCHEMA} TO {WAREHOUSE_ROLE};
    GRANT SELECT ON {_GRANT_LIST} TO {WAREHOUSE_ROLE};
    REVOKE ALL ON {_INTERNAL_LIST} FROM {WAREHOUSE_ROLE};
{_DROP_DEFAULT_ACL}
END $$;
"""

# The reverse: drop the eight grants and the schema usage, leaving the role connected but
# able to read nothing. It cannot put back the marker grants the forward direction
# revoked, because it has no way to know whether they existed before.
REVOKE_VIEWS = f"""
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{WAREHOUSE_ROLE}') THEN
        RETURN;
    END IF;

    REVOKE ALL ON {_GRANT_LIST} FROM {WAREHOUSE_ROLE};
    REVOKE ALL ON SCHEMA {SCHEMA} FROM {WAREHOUSE_ROLE};
END $$;
"""


class Migration(migrations.Migration):
    dependencies = [
        ("analytics", "0004_analytics_incremental_views"),
    ]

    operations = [
        migrations.RunSQL(GRANT_VIEWS, REVOKE_VIEWS),
    ]
