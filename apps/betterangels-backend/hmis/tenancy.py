"""Tenancy helpers for Clarity ids.

Clarity owns the clients and decides which of them a session may see, so there
is no client row of ours to check access against. What we do hold is a client's
notes: every linkage row names the client's Clarity id and the organization that
wrote it. That is enough to refuse attaching work to a client another agency has
already claimed, without inventing a client mirror or asking Clarity twice.
"""

from accounts.models import User
from hmis.models import HmisNoteLocation


def client_is_linked_to_another_organization(user: User, client_hmis_id: str) -> bool:
    """Whether every linkage we hold for this client belongs to other agencies.

    A client we hold nothing about is not claimed by anyone: refusing there would
    make every new client unattachable, and Clarity's own session is the
    authority on whether the caller may see it.
    """
    links = HmisNoteLocation.objects.filter(client_hmis_id=client_hmis_id)

    if not links.exists():
        return False

    return not links.filter(organization__in=user.organizations_organization.all()).exists()
