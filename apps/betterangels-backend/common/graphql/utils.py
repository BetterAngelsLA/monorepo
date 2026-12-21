from typing import TYPE_CHECKING

from django.core.exceptions import PermissionDenied
from strawberry import UNSET

from common.utils import get_or_none

if TYPE_CHECKING:
    from organizations.models import Organization

#: The refusal every org-scoped surface uses, so an unknown org and an unauthorized one
#: read identically to the caller.
ORG_PERMISSION_DENIED_MESSAGE = "You do not have access to this organization."


def org_or_deny(org_id: object) -> "Organization":
    """Resolve a client-supplied organization id, failing closed.

    A missing, unknown, or malformed id (``""``, a UUID string, ``None``, or the
    ``strawberry.UNSET`` an omitted optional filter field carries) is a permission
    problem — ``PermissionDenied`` — never a ``DoesNotExist`` crash or a ``ValueError``.
    ``get_or_none`` is the house guard for exactly that (``common.utils``).

    **Existence only.** It deliberately does not check authority: callers pair it with
    ``require_can``/``can`` at the resolved org (ADR 0001 §2.6, finding F7 — ``can`` never
    implies the organization exists, so the two checks are separate and both required).

    Lives here so the four org-scoped schema modules (``accounts``, ``reports``,
    ``regions``, ``teams``) share one refusal instead of four that can drift apart.
    Module-level rather than a method: strawberry-django resolvers are invoked unbound.
    """
    # An omitted optional filter field carries ``strawberry.UNSET``, not ``None``:
    # it names no org, so deny before the lookup.
    if org_id is UNSET:
        raise PermissionDenied(ORG_PERMISSION_DENIED_MESSAGE)

    from organizations.models import Organization

    org = get_or_none(Organization.objects.all(), org_id)
    if org is None:
        raise PermissionDenied(ORG_PERMISSION_DENIED_MESSAGE)
    return org
