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

**Do.**
- Interim: a server-side cap (newest N) with a documented constant, and map copy
  that says pins are limited when the cap is hit.
- Real fix: a viewport query — `hmisNoteLocations(clientHmisId, bbox, window)`
  (`hmis_note_locations` in Python) returning pins inside the map's region, plus a count for what is outside.
  `useClientNoteLocationsHmis` already tracks a `truncated` flag; it will read
  it from that count instead of comparing page size to `total_count`.

**Done when.** A client with thousands of located notes opens the Locations tab
without a multi-megabyte response, and the count the map shows matches the pins
it draws.

## 2. Note bodies: rich text

**Today.** The note form is a plain text field. On edit, `toClarityHtmlHmis`
escapes the text and wraps paragraphs (`<p>`, `<br />`) so Clarity keeps the
block structure; an unedited save sends Clarity's original HTML back untouched.
Bold, italics and lists cannot be authored.

**Do.** Pick an editor (the existing BA rich-text editor, or a minimal
bold/italic/list toolbar) and change `toClarityHtmlHmis` from a text renderer to
a validator: allow a fixed tag subset, reject or strip everything else. Keep the
unedited-save path as is — it is the only thing that round-trips Clarity's own
markup exactly.

**Done when.** A note authored with bold and a bulleted list renders the same in
the app and in Clarity's UI, and a note with unsupported markup is flattened
rather than rejected.

## 3. Partial attaches after a Clarity write

**Today.** Clarity assigns the note id, so creating a note and attaching its
location, services and tasks is a saga of independent requests. The create screen
retries only the steps that failed (`appliedStepsRef`), and the snackbar says the
note was saved with details missing. Leaving the screen loses that state: the
note stays in Clarity with no way to finish it from the app.

**Do.** Record the pending attach (Clarity note id + which steps are outstanding)
so it survives the screen: either a small backend table keyed by note id with a
retry worker, or a banner on the note view that lists the missing links and
offers the retry. The second is cheaper and keeps the backend out of the note's
content.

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
- **Verify the full-PUT update live.** The update body is built from the client
  as Clarity returned it, so an edit does not blank fields. Whether Clarity
  also requires columns it did not return (`personal_id`,
  `unique_identifier`) is unverified — confirm against sandbox before relying
  on partial responses.
- **The Docs/Files tab is broken after the direct login.** Found on the
  sandbox (5 Dec), in two independent layers:
  1. **The older client expects the API host at its base.** The file screens
     use `libs/expo/shared/clients`' `ClientHmis`, which reads `hmis_api_url`
     from `AsyncStorage` and joins *root* paths (`/client-file-categories`,
     `/clients/{id}/client-files`) onto it. That base is Clarity's API host —
     sandbox `https://api-betterangels-sandbox.clarityhs.com` — and the only
     place its name appears is the `api_url` cookie Clarity sets during login.
     Nothing writes the key since the direct login replaced the interceptor,
     and `interceptorHmis` does not see the login mutation's traffic. With the
     API host seeded by hand the tab stops saying "HMIS API URL not found" and
     answers `401`, which is the second layer.
  2. **The API host has no session from the WebView login.** The older client
     sends `Authorization: Bearer <auth_token>` read by `getAuthTokenHmis`
     from `CookieManager.get(HMIS_AUTH_DOMAIN_STORAGE_KEY)`. The direct login
     leaves the web host's `auth0_session_*` / `YII-XSRF-TOKEN` and no
     `auth_token` for the API host, so a request with the right base is still
     unauthenticated. The 401 is not a missing header but a host/session
     mismatch: Profile/History work because the direct client talks to the web
     host, where that session lives.
  Do **not** simply persist `api_url` for the direct client:
  `resolveHmisBaseUrl` resolves the web host and `/api1` paths, and the API
  host does not serve `/api1`. The real choices are:
  - move the Docs/Files tab to the direct client: add the file-category,
    file-name and client-file calls to `apiClientHmis` under `/api1` (the
    routes exist on the web host — they answer 401 unauthenticated — but the
    direct client has no methods for them yet), so the tab uses the same cookie
    session as the other direct reads; or
  - keep the older client and seed the API host **and** its `auth_token` at
    login (parse both from `readClarityCookieHeaderHmis`'s raw Cookie header),
    which also means letting the dashboard establish that session before the
    WebView closes.
  The second half is why the URL fix alone must not ship.
- **Confirm the SSN round-trip.** SSNs are requested with the client detail and
  resent on save when present. Confirm Clarity returns them for a session that
  may read them, and that omitting them (when it does not) leaves them alone.

