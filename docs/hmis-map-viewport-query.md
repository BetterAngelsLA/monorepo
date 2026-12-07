# HMIS map: viewport-bounded location query

Status: **skeleton — do not merge as the final implementation.** This document
and the skipped acceptance tests exist so the follow-up has a concrete contract
and does not get lost after the interim cap in #2772.

## Why

The Locations map currently asks for all of a client's located notes and the
server caps the response at `HMIS_NOTE_LOCATIONS_MAX` (500). That makes the
response finite, but it still means:

- a client with many pins may have pins missing from the map;
- the map must show a truncation notice instead of the actual viewport;
- every map open transfers up to 500 rows even when the viewport holds a few.

The real fix is to ask for the pins in the map's current bounds. The client
already knows its region from `MapViewport`; the server should use it.

## Proposed API

Add a new field rather than changing the existing one in place. That keeps the
current capped field working for app versions that have not received the
viewport query yet.

```graphql
input HmisMapBoundsInput {
  west: Float!
  south: Float!
  east: Float!
  north: Float!
}

type HmisNoteLocationsViewport {
  pins: [HmisNoteLocationType!]!
  outsideCount: Int!
}

extend type Query {
  hmisNoteLocationsInBounds(clientHmisId: String!, bounds: HmisMapBoundsInput!): HmisNoteLocationsViewport!
}
```

Notes:

- `outsideCount` is the number of located notes for this client outside
  `bounds`. It lets the map say “some pins are outside this view” without
  loading them.
- The server still applies the existing 500-row cap to `pins` as a safety net,
  but in a normal viewport it should be far below the cap. If `outsideCount`
  is zero and `pins` is below the cap, no notice is shown.
- Keep organization scoping and `IsHmisAuthenticated` identical to
  `hmisNoteLocations`. A viewport must not become a way to read a client in
  another organization.
- Validate bounds before querying:
  - `-180 <= west < east <= 180`;
  - `-90 <= south < north <= 90`;
  - reject NaN/infinity and degenerate boxes with `ValidationError`.
  - The first implementation can reject antimeridian-crossing boxes; document
    that limitation if it does.
- Use the PostGIS geography index on `Location.point` (`ST_Within` /
  `ST_MakeEnvelope`). Do not build a raw SQL string from the coordinates.

`window` from the earlier follow-up note is intentionally deferred: clustering
is client-side today. If a future server-side aggregation needs a zoom/window
parameter, it should be a new field, not a hidden argument on this one.

## Client plan

1. Add `hmisNoteLocationsInBounds` and its generated operation.
2. In `InteractionsMap`, read the current region and debounce a query on
   `onRegionChangeComplete` (300–500 ms) so panning does not fire per frame.
3. Pass the previous pins while the new viewport loads; do not blank the map.
4. Use `outsideCount > 0` for the notice. Keep the current capped query as a
   fallback while an older backend is deployed.
5. Remove the 500-row cap/count notice after the viewport field has shipped to
   the supported app versions.

## Acceptance criteria

- A client with 1,000 located notes returns only the pins inside the requested
  bounds; `outsideCount` reports the rest.
- Moving the map changes the returned pins and does not leave stale pins from
  the previous viewport.
- A viewport with every pin inside it returns `outsideCount: 0` and no notice.
- Invalid or degenerate bounds are rejected with a client-visible error.
- Pins belonging to another organization are never returned or counted.
- A client with a deleted `Location` row (no pin) is neither returned nor
  counted.
- The response stays bounded even for a viewport that contains more than 500
  rows.

## Rollout

- Deploy the backend field first; it is additive.
- Ship the app with a fallback to `hmisNoteLocations`.
- After the minimum supported app version uses the viewport field, deprecate
  the capped field and remove `hmisNoteLocationsCount` once nothing reads it.

## Tracking

This skeleton is intentionally incomplete and is tracked in #2779. The
skipped tests in
`apps/betterangels-backend/hmis/tests/test_viewport_locations.py` describe the
acceptance cases; replace their `skip` markers as the implementation lands.
