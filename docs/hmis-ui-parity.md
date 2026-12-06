# HMIS ↔ BetterAngels UI/UX parity audit

The HMIS screens are a separate surface for the same workers. This document
compares them with the BetterAngels (BA) client experience and tracks the fixes
that bring the two close enough that a worker does not have to relearn a flow.

**Method.** Screen-by-screen code comparison, then a device pass over the same
flows in both apps. "Clarity owns the data" differences (fields that cannot
exist for an HMIS client) are listed separately from UI differences that are
ours to fix.

## Where the experiences stand

| Flow | BetterAngels | HMIS today | Verdict |
| --- | --- | --- | --- |
| File management | Row tap opens `DocumentMenuSheet` (View / Edit name / Download / Delete), delete goes through `DeleteModal`, row is disabled while deleting, success snackbar. | Row tap opens the file; a delete ✕ sits on the row and confirms with a native `Alert`; no menu, download or rename. | **Fix** — adopt the menu + confirmation pattern. |
| Note create | `NoteForm`: Purpose, Date/Time, Team, Location, services, tasks, Public Note; `BottomActions` with discard modal, Save as Draft and Submit. | `NoteFormHmis` field cards (Title, Location, Date, Program, services, tasks, note); note body opens the shared `GirpNoteForm`; actions live in the screen's `Form.Page`. | **Align layout/actions** — same section rhythm and bottom action bar; keep Clarity-only fields. |
| Note edit | Full `NoteForm` in edit mode, including delete. | `NoteEditHmis` edits only title and body. | **Fix** — reuse `NoteFormHmis` so date/program/services/tasks can be changed, and match the BA edit layout. |
| Interactions tab | BA interactions list with add flow. | `ClientInteractionsViewHmis` list with add-note action. | Compare empty/loading states and add-button placement. |
| Client profile | Cards + edit sections (Full Name, Personal Info, Important Notes, Demographic). | Same card pattern, Clarity-owned subset; Important Notes removed. | Mostly parity; check section titles/ordering. |
| Create client | Full intake form. | Full Name only (Clarity API constraint). | Align shell/labels; cannot add fields Clarity does not accept. |
| Tasks | Shared task form components. | `TaskModalHmis` + `ClientTasksViewHmis`. | Check modal/action parity. |
| Locations | Shared map/list. | Shared map; empty copy "No Interactions found". | Check empty/truncated copy. |
| Empty/loading/error | Illustrated empty states, generic errors. | Plain text ("No documents", "Displaying 0 of 0 tasks"). | **Fix** — reuse BA empty-state components/copy. |
| Tabs | Profile/Docs/Interactions/Locations/Tasks/Referrals. | Profile/Files/Notes/Locations/Tasks/History/Programs. | Labels are intentional; styling is shared. |

## Prioritized fixes

1. **File management menu (P0).** Replace the row delete ✕ with a document
   menu sheet: View, Download, Delete; delete confirms through `DeleteModal`
   and disables the row while in flight. Reuse `DocumentMenu`/`BottomSheetModalControlled`
   rather than a new pattern.
2. **Note edit parity (P0).** Use the create form for edit so date, program,
   services and tasks are editable; keep the BA action bar (cancel/discard,
   save) and delete affordance.
3. **Note create layout (P1).** Match the BA section rhythm and `BottomActions`
   (discard modal, Save as Draft, Submit) where Clarity supports it.
4. **Empty/loading/error states (P1).** Reuse the BA empty-state illustration
   and copy for documents, notes, tasks and locations.
5. **Create-client shell (P2).** Align the form header/labels and error/snackbar
   behavior; keep the full name-only scope.
6. **Task/location polish (P2).** Compare modals, filters and map empty copy.

## Not parity bugs

- Purpose, Team, Public Note and the BA-only demographic/contact fields have no
  Clarity equivalent; HMIS forms should not grow them.
- Aliases are accepted by Clarity but not persisted (documented in
  `hmis-direct-followups.md`).

## Next passes

- Capture the same screen set in both apps (profile, files, note create/edit,
  note view, tasks, locations) and annotate spacing/typography/action-bar
  differences.
- Turn each P0/P1 item into a PR with a device check in both experiences.
