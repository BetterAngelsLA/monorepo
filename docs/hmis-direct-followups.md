# HMIS direct: open follow-ups

Tracking document for work deliberately left out of the direct-HMIS PRs
(#2741, #2744, #2757, #2760, #2761). Each section states what exists today, what is missing,
and what "done" means, so a follow-up PR can pick an item without re-deriving
the context.

## 1. Map pins: bound the query instead of paginating it

**Today.** `hmisNoteLocations(clientHmisId)` — the GraphQL field declared as
`hmis_note_locations` in `hmis/schema.py` — returns every note of one client
that has a location recorded against it, unbounded. The map draws all pins at
once, so a page token would only make the client loop — the set, not the
request, is what needs bounding.

**Done (interim).** `hmis_note_locations` returns the newest
`HMIS_NOTE_LOCATIONS_MAX` (500) rows and `hmis_note_locations_count` returns the
full count, so the map shows its truncation notice when the cap or the notes
page hides data.

**Remaining (real fix).** A viewport query —
`hmisNoteLocations(clientHmisId, bbox, window)` (`hmis_note_locations` in
Python) returning pins inside the map's region, plus a count for what is
outside. The client's `truncated` flag already reads a count.

**Done when.** A client with thousands of located notes opens the Locations tab
without a multi-megabyte response, and the count the map shows matches the pins
it draws.

## 2. Note bodies: rich text

**Today.** The note form is a plain text field. On edit, `toClarityHtmlHmis`
escapes the text and wraps paragraphs (`<p>`, `<br />`) so Clarity keeps the
block structure; an unedited save sends Clarity's original HTML back untouched.
Bold, italics, underline, lists, checkbox lists and blockquotes cannot be authored.

**Done (WYSIWYG HTML).** The note editor uses the native
`react-native-enriched-html` input with bold, italic, bullet and numbered-list
controls. HTML is the source of truth end to end. Saves pass through
`sanitizeClarityNoteHtmlHmis`, which allows only `<p>`, `<br>`, `<strong>`,
`<em>`, `<u>`, `<ul>`, `<ol>`, `<li>` and `<blockquote>`, keeps the checkbox
list markers, strips other attributes, and drops script/style content. The note
view renders the same sanitized HTML with `EnrichedText`. The unedited-save path
still returns Clarity's original HTML untouched.

**Done when.** A note authored with bold and a bulleted list renders the same in
the app and in Clarity's UI, and a note with unsupported markup is flattened
rather than rejected.

## 3. Partial attaches after a Clarity write

**Today.** Clarity assigns the note id, so creating a note and attaching its
location, services and tasks is a saga of independent requests. The create screen
retries only the steps that failed (`appliedStepsRef`), and the snackbar says the
note was saved with details missing. Leaving the screen loses that state: the
note stays in Clarity with no way to finish it from the app.

**Done (device-side retry).** The creator writes the outstanding steps and
their values to the keychain, keyed by Clarity note id. The note view reads that
record and shows a banner naming what did not attach with a one-tap **Retry**
that replays only those steps; a successful replay deletes the record. If the
record cannot be stored, the existing snackbar still tells the user the note
was saved with details missing.

**Done when.** A user who backgrounds the app mid-attach sees the outstanding
work on the note and can finish it in one tap.

## 4. Authz and identity edges

These predate the direct-read work but are load-bearing for it.

- **`HmisUserLink` is not instance-scoped.** Sandbox and production share a
  numeric id space. Add the Clarity host (or a base-URL hash) to the link and
  match on it, so a link verified against sandbox cannot authenticate production.
- **`hmisSessionLink` is anonymous and unthrottled.** It exchanges a Clarity
  session for a BA session. Require an authenticated BA session first and rate
  limit the mutation.
- **Email-based account linking is a takeover vector.** Bind a Clarity user to a
  BA user by Clarity user id plus agency, never by an email address that Clarity
  reports.
- **First Clarity user of an unmapped agency becomes ORG_ADMIN.** Require an
  explicit approval (invite, or an admin action) before that promotion.
- **Stale memberships.** `HmisUserLink` survives the user losing their
  organization role. Revoke the link when the last agency-matching membership is
  removed.
- **Remember-device does not stick.** The app sends it, but Auth0 still
  challenges MFA. Confirm the IdP's policy; if it cannot remember the device,
  drop the parameter rather than implying it works.
- **Client attach on a Clarity id.** `tasks/schema.py` refuses a task when
  another organization holds the client's linkage rows, through
  `hmis/tenancy.py`; the HMIS linkage mutations do the same. A client we hold
  nothing about is left to Clarity, which scopes what a session may see. What
  remains is the client we have never written anything about: an agency could
  still attach a task to it. Closing that needs either a client mirror with
  tenancy or a Clarity-side check per call — decide which before opening the
  next PR.

**Done when.** Each bullet has a test that fails against the current behaviour.

## 5. Backend cost

- `IsHmisAuthenticated` reads the session row on every HMIS request. Cache the
  flag on the request object if the cost shows up in a profile.
- `pghistory` remains on BA's `ClientProfile` and `Note`. The HMIS link tables
  dropped it because nothing reads their events, and `HmisClientProfile` went
  with the mirror (migration 0009), so there is no HMIS profile table left to
  decide about.

## 6. Test coverage worth adding

- The notes tab's paging through the shared `InfiniteList` (the hook is covered;
  the list's `onEndReached` path is not).
- The map's `truncated` copy.
- A cross-tenant case for `hmisNoteLinkages` at the GraphQL layer (the API tests
  cover `hmisNoteLocations` and the unlink path).

## Notes on decisions already taken

- `stripHtml` stays; `sanitizeHtmlString` drops block boundaries and leaves
  entities encoded, which would corrupt both the cards and the edit form.
- `humanizeDateHmis` stays; `formatDistanceToNowStrict` says "6 hours ago" for
  today, "10 days ago" for a week, and never "1 year 2 months ago".
- The HMIS cookie header reader stays separate from the native-jar readers:
  the sign-in WebView writes the WebKit store, the fetch CSRF flow writes the
  native jar, and merging them breaks one of the two.

## 7. HMIS client cutover leftovers

Found while reviewing #2760 and walking the client flows.

- **Demo client screen — done in #2761.** `/hmis-direct-client/{id}`
  (`HmisClient` with Profile/History/Programs) is gone. `clientDetailRouteHmis`
  resolves `/client/{id}` for every current caller (search, create, note
  create), and the Clarity-backed `ClientHmis` now owns History and Programs.
  `hmis-file` and `RestDebugHmis` are separate screens and were left alone.
- **BetterAngels-only edit sections — done in #2760/#2761.** Important Notes
  is gone; Personal Info keeps only date of birth, its quality and veteran
  status; Demographic keeps gender, identity text and race. The view model has
  no BA-only fields left, so a stale edit URL is answered by
  `InvalidSectionHmis` instead of a form. Decide separately whether those
  fields get a BA-owned store.
- **Full-PUT update — verified, with one field the API ignores.** Editing the
  middle name on the sandbox saved and left the name quality, suffix and date of
  birth intact; Clarity did not require `personal_id` or `unique_identifier`
  back. The alias is the exception: it is sent as `screenValues.alias` (as
  create does) and Clarity accepts the PUT but does not persist it; treat alias
  as read-only until the API behaviour is confirmed.
- **SSNs are masked and cannot be echoed back.** Clarity returns them masked,
  and sending those values on a full PUT answers `422` with “Social Security
  Number is invalid”. The app therefore no longer requests or sends SSNs; a
  full PUT without them is accepted. This means an SSN cannot be preserved by
  the app — if Clarity clears it on a full replace, that is a known limitation
  until the API offers a way to leave the columns alone.
- **Docs/Files tab — ported to the direct client.** Categories, file names,
  one client's files and the base64 upload now go through `apiClientHmis` at
  `/api1` on the web host, and thumbnails/content use the same base. The older
  `hmis_api_url`/API-host `auth_token` path is no longer on this screen, so the
  two-layer failure found on the sandbox (missing base then 401) does not
  apply. Verified on the sandbox: the Docs tab loaded its categories, a test
  document uploaded, the list showed its authenticated thumbnail and opening it
  rendered the content.
- **Confirm the SSN round-trip.** SSNs are requested with the client detail and
  resent on save when present. Confirm Clarity returns them for a session that
  may read them, and that omitting them (when it does not) leaves them alone.
