# HMIS direct: open follow-ups

Tracking document for work deliberately left out of the direct-HMIS PRs
(#2741, #2744, #2757). Each section states what exists today, what is missing,
and what "done" means, so a follow-up PR can pick an item without re-deriving
the context.

## 1. Map pins: bound the query instead of paginating it

**Today.** `hmisNoteLocations(clientHmisId)` returns every note of one client
that has a location recorded against it, unbounded. The map draws all pins at
once, so a page token would only make the client loop — the set, not the
request, is what needs bounding.

**Do.**
- Interim: a server-side cap (newest N) with a documented constant, and map copy
  that says pins are limited when the cap is hit.
- Real fix: a viewport query — `hmisNoteLocations(clientHmisId, bbox, window)`
  returning pins inside the map's region, plus a count for what is outside.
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
- **Client attach on a Clarity id.** Tasks and service requests are refused when
  another organization holds the client's linkage rows (`hmis/tenancy.py`), and
  a client we hold nothing about is left to Clarity, which scopes what a session
  may see. What remains is the client we have never written anything about: an
  agency could still attach a task to it. Closing that needs either a client
  mirror with tenancy or a Clarity-side check per call — decide which before
  opening the next PR.

**Done when.** Each bullet has a test that fails against the current behaviour.

## 5. Backend cost

- `IsHmisAuthenticated` reads the session row on every HMIS request. Cache the
  flag on the request object if the cost shows up in a profile.
- `pghistory` remains on `HmisClientProfile` (and on BA's `ClientProfile` and
  `Note`). The two HMIS link tables dropped it because nothing reads their
  events. Decide the same question for the profile table rather than leaving it
  by default.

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

- **Delete the demo client screen.** `/hmis-direct-client/{id}` (`HmisClient`
  with Profile/History/Programs tabs) is no longer reached: search, create and
  the note flows now open `/client/{id}`, which renders the Clarity-backed
  `ClientHmis`. The demo route, its tabs and the `hmis-file`/`RestDebugHmis`
  screens it pulls in should go, so there is one HMIS client screen.
- **Hide BetterAngels-only edit sections in HMIS mode.** Important Notes,
  pronouns, CA ID and the other fields Clarity does not own have no store once
  the mirror is gone. Saving one now reports that it cannot be saved; the
  affordance should be hidden instead. Decide whether those fields move to a
  BA-owned store.
- **Verify the full-PUT update live.** The update body is built from the client
  as Clarity returned it, so an edit does not blank fields. Whether Clarity
  also requires columns it did not return (`personal_id`,
  `unique_identifier`) is unverified — confirm against sandbox before relying
  on partial responses.
- **The Docs/Files tab is broken after the direct login.** Found on the
  sandbox (5 Dec), and diagnosed in two layers:
  1. **Base URL.** The file screens use the older `ClientHmis` REST client,
     which reads `hmis_api_url` from `AsyncStorage` — a value only the retired
     login interceptor ever wrote. The direct login instead names the API host
     in Clarity's `api_url` cookie: sandbox is
     `https://api-betterangels-sandbox.clarityhs.com` (note the `api-` host,
     not the web host). Reading that cookie and caching it fixes the URL.
  2. **Auth.** With the correct host the request answers `401`. The older
     client sends `Authorization: Bearer <auth_token>`, read from an
     `auth_token` cookie for that API host; the direct login leaves none there
     (only the web host's `auth0_session_*` / `YII-XSRF-TOKEN`), because the
     sign-in WebView closes on the `/horizon` transition before the Clarity
     dashboard's own API calls can establish the API-host session.
  Next step: either let the WebView reach the dashboard and wait for the API
  session, have the login exchange its cookies for an API token, or move the
  file screens to the direct client (cookies on the web host, which the direct
  client already uses). The URL half alone is not a fix; do not ship it.
- **Confirm the SSN round-trip.** SSNs are requested with the client detail and
  resent on save when present. Confirm Clarity returns them for a session that
  may read them, and that omitting them (when it does not) leaves them alone.

