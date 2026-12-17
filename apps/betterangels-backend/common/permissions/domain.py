"""Which domains the backend enforces via grants vs legacy (ADR 0001 §4.1).

The per-org permission report and its equivalence tests read this to decide
whether the domain's GLOBAL tier (superuser / global Role /
``user_permissions``) is enforceable at any org — and may therefore be folded
into effective per-org entries.  Every domain is now grant-only:

* grant-only — enforced via grants (``can()``/``scopes()``); the global tier is
  enforceable at any org, and legacy ``PermissionGroup`` rows are INERT: not
  reported and never consulted for authority.  ``LEGACY_INERT_APPS`` lists
  these — shelters, teams, reports, member management (``organizations.*`` on
  the org root), the client family (clients, RFC 0002), referrals, tasks
  (RFC 0003 slice 1), and notes/service requests (RFC 0003 slice 2).  Every
  permission of those apps is grant-backed by a Role, so the legacy arm is
  fully redundant.

The grant-only set is the single source of truth here — it is what the
:func:`accounts.selectors.organization_effective_permissions` fold may include
from the global tier (``GLOBAL_TIER_ORG_APPS`` is that same set, named for what
it drives).  Keep it in step with the ADR §4.1 migration matrix as domains cut
over.
"""

#: Grant-only domains — legacy ``PermissionGroup`` rows are inert: not reported
#: and never consulted for authority.  Shelters, teams, reports, member
#: management (``organizations.*`` — bound to the org-root Organization model), the
#: client family (RFC 0002 — SHARED read / SHARED write), referrals (the whole
#: bundle rides the scoped ``Caseworker`` Role), tasks (RFC 0003 slice 1 —
#: writes ``can_obj`` over the org-scoped Role, reads SHARED), and notes/service
#: requests (RFC 0003 slice 2 — same shape over the note's org).
#:
LEGACY_INERT_APPS: frozenset[str] = frozenset(
    {"shelters", "teams", "reports", "organizations", "clients", "tasks", "notes", "referrals"}
)


def is_cut_over(perm: str) -> bool:
    """Whether *perm* is enforced by grants only (legacy rows are inert)."""
    app_label = perm.split(".", 1)[0]
    return app_label in LEGACY_INERT_APPS


#: Domains where the global tier is enforceable at any org — exactly the
#: grant-only set (the effective per-org report may fold global-tier
#: permissions of these apps).  Kept as its own name so the fold reads
#: "GLOBAL_TIER_ORG_APPS" without implying the two could diverge.
GLOBAL_TIER_ORG_APPS: frozenset[str] = frozenset(LEGACY_INERT_APPS)
