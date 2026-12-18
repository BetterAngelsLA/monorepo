from accounts.permissions import UserOrganizationPermissions
from clients.models import (
    ClientContact,
    ClientDocument,
    ClientHouseholdMember,
    ClientProfile,
    ClientProfileImportRecord,
    HmisProfile,
    SocialMediaProfile,
)
from common.permissions.config import RoleDef, TemplateConfig
from notes.models import Note, ServiceRequest
from notes.permissions import NoteImportRecordPermissions, PrivateDetailsPermissions
from referrals.models import Referral
from tasks.models import Task
from teams.models import Team

# The client family's full-CRUD bundle, shared by the legacy template and the
# scoped Role so the two cannot drift apart while both exist (ADR 0001 §5.1).
# Order is per model, ADD/CHANGE/DELETE/VIEW, matching the previous hand lists.
CLIENT_FAMILY_PERMS = [
    perm
    for model in (ClientProfile, ClientContact, ClientHouseholdMember, HmisProfile, SocialMediaProfile)
    for perm in (model.perms.ADD, model.perms.CHANGE, model.perms.DELETE, model.perms.VIEW)
]

# Client documents are the one Attachment-shaped model with its own reach (the
# uploader's org), so their authority is declared on ``ClientDocument`` rather
# than inherited from the shared ``Attachment`` table.
CLIENT_DOCUMENT_PERMS = [
    perm
    for perm in (
        ClientDocument.perms.ADD,
        ClientDocument.perms.VIEW,
        ClientDocument.perms.CHANGE,
        ClientDocument.perms.DELETE,
    )
]

# The task bundle (RFC 0003 slice 1), shared by the legacy template and the
# scoped Role so the template stays the Role's superset by construction.
TASK_PERMS = [Task.perms.ADD, Task.perms.VIEW, Task.perms.CHANGE, Task.perms.DELETE]

# The note bundle (RFC 0003 slice 2), shared by the legacy template and the
# scoped Role so the template stays the Role's superset by construction.
# Private details ride it: the note object arm is not wired yet, so the only
# scoped lever is the org-wide one, and a Role without it would see nothing.
NOTE_PERMS = [
    Note.perms.ADD,
    Note.perms.VIEW,
    Note.perms.CHANGE,
    Note.perms.DELETE,
    PrivateDetailsPermissions.VIEW,
]

CASEWORKER = TemplateConfig(
    name="Caseworker",
    permissions=[
        # App-entry capability: the mobile shell is shared by outreach and
        # HMIS users; detailed surfaces still gate on their own permissions.
        # Org Admin/Superuser use the admin portal's ACCESS_ORG_PORTAL instead;
        # an admin who needs the mobile app also holds Caseworker/HMIS Member.
        UserOrganizationPermissions.ACCESS_BETTERANGELS_APP,
        *NOTE_PERMS,
        # ServiceRequest: ADD only.  SR writes gate through the owning note's
        # org (SR is not org-scoped yet — its ``service`` hop cannot resolve);
        # the model-level VIEW/CHANGE/DELETE perms move with the
        # service-catalog cutover, mirroring the Role bundle.
        ServiceRequest.perms.ADD,
        # Client models: full CRUD
        *CLIENT_FAMILY_PERMS,
        *TASK_PERMS,
        # Client documents are upload-org-owned (their own upload_org anchor), so
        # the scoped Role carries the full bundle.  Note and shelter attachments
        # are parent-gated and need no Attachment permissions.
        *CLIENT_DOCUMENT_PERMS,
        # Teams: VIEW only (role-backed below).
        Team.perms.VIEW,
    ],
    invite_html="account/email/email_invite_organization.html",
    invite_txt="account/messages/email_invite_organization.txt",
)


# ── HMIS member ─────────────────────────────────────────────────────────
# A Clarity (HMIS) user is provisioned from their Clarity login and owns
# nothing on the BetterAngels side: the clients and notes they work on live in
# Clarity, behind ``IsHmisAuthenticated``.  What remains here is the local
# scaffolding the HMIS screens write through — tasks and service requests on an
# HMIS note.
#
# No ClientDocument permissions. Files are Clarity's, so
# ``clients.view_clientdocument`` would buy an HMIS member nothing while opening
# BetterAngels' own client documents — it is the gate on ``clientDocuments``.
#
# Deliberately absent: NOTE_PERMS and CLIENT_FAMILY_PERMS.  Granting them is
# what let an HMIS user call the BetterAngels notes and clients API, which
# their app never shows and which is a different workflow entirely.  An agency
# that genuinely wants both is added to a non-HMIS organization; the member
# template is what makes that a deliberate act.
HMIS_MEMBER = TemplateConfig(
    name="HMIS Member",
    permissions=[
        UserOrganizationPermissions.ACCESS_BETTERANGELS_APP,
        *TASK_PERMS,
        ServiceRequest.perms.ADD,
        Team.perms.VIEW,
    ],
    invite_html="account/email/email_invite_organization.html",
    invite_txt="account/messages/email_invite_organization.txt",
)


# ── Role definition (ADR 0001 §2.2 — scoped caseworker capability) ───────
# The scoped ``Caseworker`` Role backs the cut-over slices of the caseworker
# template: teams read (``teams.view_team``), the client family (ADR 0001 §5.1,
# RFC 0002 — SHARED read / SHARED write), referrals (RFC 0003), the task slice
# (RFC 0003 slice 1) and the note slice (RFC 0003 slice 2 — org-scoped writes,
# SHARED reads).
CASEWORKER_ROLE = RoleDef(
    name=CASEWORKER.name,
    permissions=[
        UserOrganizationPermissions.ACCESS_BETTERANGELS_APP,
        Team.perms.VIEW,
        # Task slice — RFC 0003 slice 1: org-scoped writes via ``can_obj``,
        # reads SHARED (the ``can_anywhere`` checker).
        *TASK_PERMS,
        # Note slice — RFC 0003 slice 2: org-scoped writes via ``can_obj``,
        # reads SHARED.  Note attachments ride the note gate.
        *NOTE_PERMS,
        # ServiceRequest: deliberately absent from the scoped role — SR is not
        # org-scoped in this slice (its ``service`` hop cannot resolve until
        # OrganizationService is org-scoped), and E005 forbids a scoped Role
        # carrying perms on an undeclared model.  The SR gates ride the owning
        # note's org instead; the perms return with the service-catalog cutover.
        # Client family — the RFC 0002 cutover bundle.
        *CLIENT_FAMILY_PERMS,
        # Client documents — reach is the uploading org, reads SHARED.
        *CLIENT_DOCUMENT_PERMS,
        # Referrals ride the same scoped Role (RFC 0003 / #2574).
        Referral.perms.ADD,
        Referral.perms.CHANGE,
        Referral.perms.VIEW,
        Referral.perms.DELETE,
    ],
    is_invitable=CASEWORKER.is_invitable,
)

# The scoped counterpart of ``HMIS_MEMBER``.  ServiceRequest is absent for the
# same reason it is absent from ``CASEWORKER_ROLE``: E005 forbids a scoped Role
# carrying perms on a model that declares no org scoping.  The template keeps
# the ADD permission while the legacy arm is still written.  Client documents
# are absent too — HMIS members are not caseworkers and must not read them.
HMIS_MEMBER_ROLE = RoleDef(
    name=HMIS_MEMBER.name,
    permissions=[
        UserOrganizationPermissions.ACCESS_BETTERANGELS_APP,
        Team.perms.VIEW,
        *TASK_PERMS,
    ],
    is_invitable=HMIS_MEMBER.is_invitable,
)


# The import endpoints write platform-shared records and have no org anchor, so
# their record-level permissions are global-tier authority.  A dedicated global
# role keeps them out of the member templates (and out of any org grant).
DATA_IMPORTER_ROLE = RoleDef(
    name="Data Importer",
    permissions=[
        ClientProfileImportRecord.perms.ADD,
        ClientProfileImportRecord.perms.VIEW,
        NoteImportRecordPermissions.ADD,
    ],
    is_global=True,
    is_invitable=False,
)
