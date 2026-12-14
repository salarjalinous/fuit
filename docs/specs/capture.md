# Capture and The Line

Status: v1, 2026-12-13. Owner: capture thread. Builds PRD sections 6.2, 6.3, 6.5 and 7 on the data model Salar approved on 2026-12-13. Milestone: end-to-end capture on TestFlight by **Dec 29**.

## 1. Goal and user story

Goal: a user standing in front of a work photographs it in the app and, within 8 seconds, gets a server-scored result. A verified capture is stamped "[username] fuit hic, [date], [place]".

User story: "I tap Open camera at the Met, frame the painting, and press the shutter. A moment later I see 'salar fuit hic, 14 Jan 2027, The Met Fifth Avenue' with the work's title and one thing to look at more closely. I can say how the visit felt, or skip."

## 2. Flow

1. **Open camera** (from the Capture tab or a work's detail page). The app checks foreground location permission and the venue's photo policy, then asks the server for a capture session (`capture-session` Edge Function). The session holds a one-time nonce, expires in 5 minutes, and proves the photo came from an in-app camera session.
2. **Camera**: in-app only, flash forced off, no gallery button. While the camera is open the app records a short motion trace (accelerometer and gyroscope, about 20 Hz) and keeps a fresh GPS fix.
3. **Shutter**: the app takes the photo, reads the EXIF flash tag, then re-encodes to JPEG at 1024 px on the long side, which drops all EXIF (including GPS). On iOS it then signs the capture with App Attest over `nonce || sha256(stripped image) || sha256(raw signals)` (section 4).
4. **Verify**: one multipart upload to `verify-capture`: the JPEG plus a signals object (section 4). The function scores, writes, and answers.
5. **Result**: verified (stamp, points, "Look closer" fact), pending (stamp drawn in pencil, "We'll confirm this soon"), or rejected (reason and one retry tip). No network: the capture is queued on device with its signals and sent later; queued captures can be pending at best (no live session) and are dropped after 24 h.
6. **Field note**: on verified or pending only, a sheet slides up: one-tap reaction to the visit (Moved me, Glad I saw it, Not for me), up to three feeling words, 280 characters, private. Skip is always visible. Saving never changes points.

## 3. The Line: scoring

Server side only (`supabase/functions/verify-capture/score.ts`, pure and unit tested). Output: score 0 to 1, status, and reason codes.

| Signal | Weight | How it is scored |
| --- | --- | --- |
| Image | 0.50 | Cosine similarity of the capture embedding to each candidate's reference embeddings. `0.8 * ramp(top1, 0.70, 0.90) + 0.2 * ramp(top1 - runnerUp, 0, 0.05)` where the runner-up is the best different work |
| Geofence | 0.25 | 1 inside the work's radius (venue `geofence_m`, default 150 m; outdoor works 60 m), falling to 0 at radius + 2 x accuracy. Accuracy over 100 m: indoor mode, all works at the nearest venue are candidates and geofence weight halves (moved to image) |
| Device | 0.10 | App Attest assertion valid 1.0; not available (Android, simulator, attest not yet registered) 0.5 |
| Capture | 0.10 | Live session 0.5 + shutter-to-upload under 120 s 0.2 + handheld motion trace 0.3 (still but present 0.15, missing 0) |
| Behavior | 0.05 | 1.0, minus 0.5 if the account is under 24 h old, minus 0.5 if 20+ captures in 10 minutes |

Thresholds: **0.80+ verified, 0.50 to 0.80 pending, under 0.50 rejected**. Constants live in one file and are tuned in the field test (Dec 31). Model: open CLIP ViT-B/32 (`laion2b_s34b_b79k`, 512 dims) behind an embedder HTTP interface (`POST /embed`); the model name is stored with every embedding and capture so a swap re-embeds the catalog. DINOv2 is a candidate for the field test because it is stronger at same-object retrieval.

Caps (pending at best, whatever the score): no valid App Attest assertion unless the account is an allowlisted field tester (`TRUSTED_TESTER_IDS`), image similarity 0.97+ (likely the catalog image itself), indoor mode, offline queue, a stale GPS fix (`stale_fix`: `fix.at` missing, more than 120 s before the shutter, or more than 10 s after it; the app itself only uses fixes up to 30 s old). The assertion signs `nonce || sha256(stripped image) || sha256(raw signals)`, so a proxy cannot rewrite the fix.

Hard fails (rejected regardless of score): shutter time outside the camera session, simulated location flag, session missing on a live capture or reused, image hash already seen, impossible travel (over 300 km/h since the last capture), more than 60 captures in an hour, App Attest assertion present but invalid, venue photo policy `prohibited` (reason `venue_no_photo`, check-in only).

Not here: if no candidate in the geofence passes the image ramp, the function searches all public embeddings once. A strong match (top1 0.90+) elsewhere returns `not_here` and logs a provenance `challenge` event (internal; a work's status changes only after independent corroboration and human review). Unmatched: `unrecognized`, with "Report a missing work" (review queue, no points).

## 4. API contract

`POST /functions/v1/capture-session` (auth required) returns `{ session_id, nonce, expires_at }`.

`POST /functions/v1/verify-capture` (auth required), multipart:
- `photo`: JPEG, at most 2 MB, EXIF stripped (server strips APP1 again before storing).
- `signals`: JSON

```json
{
  "session_id": "uuid or null (offline queue)",
  "work_id": "uuid or null (the work the user aimed at, a hint only)",
  "shutter_at": "ISO time",
  "fix": { "lat": 40.7794, "lng": -73.9632, "accuracy_m": 18, "at": "ISO time", "mocked": false },
  "motion": { "samples": 40, "accel_std": 0.03, "gyro_rms": 0.05 },
  "flash_fired": false,
  "image_sha256": "hex"
}
```

- `app_attest` (optional, iOS): JSON `{ "key_id": "base64", "assertion": "base64" }`. Its own field because the assertion signs a hash of the raw `signals` string. clientData is the string `nonce + sha256_hex(stripped JPEG) + sha256_hex(signals as sent)`; the device hashes its UTF-8 bytes into clientDataHash. Inside `signals` it is ignored. A malformed field counts as an invalid assertion.

`POST /functions/v1/register-attest` (auth required), JSON `{ "key_id": "base64", "attestation": "base64", "session_id": "uuid" }`. The app first opens a capture session and passes its `nonce` to `attestKey` as the challenge; this consumes the session. The server verifies the attestation (Apple App Attestation Root CA, nonce extension, key id, App ID `TEAMID.app.fuit.mobile`, counter 0, production environment) and stores the key. `key_id` must be spelled exactly as Apple returns it (standard base64 with padding), so one key has one row. Responses: 200 `{ key_id, environment }`; 400 `attestation_rejected` with a `code`; 409 `session_used | session_expired | session_missing | key_registered_to_another_account`; 500 `app_attest_not_configured` when `APPLE_TEAM_ID` is not set. A key already registered is never overwritten (its counter is kept).

Assertion results in verify-capture: no key for this user, no live session, or no `APPLE_TEAM_ID`: unavailable (device 0.5, pending cap). Bad signature, wrong App ID, or a counter that does not increase: invalid (hard fail `attest_invalid`). Otherwise valid, and the stored counter advances by compare-and-set.

Response:

```json
{
  "capture_id": "uuid",
  "status": "verified | pending | rejected",
  "score": 0.86,
  "reasons": ["image_strong", "inside_geofence"],
  "work": { "id": "uuid", "title": "...", "artist_display": "...", "date_display": "..." },
  "place": { "venue_id": "uuid", "name": "The Met Fifth Avenue" },
  "captured_on": "2027-01-14",
  "points": 30,
  "repeat": false,
  "sensitive": false
}
```

The app composes the stamp from the username plus `captured_on` and `place.name`. `captured_on` is the venue's local date (America/New_York for NYC).

## 5. Data model

All tables were approved in PRD section 7 on 2026-12-13. Column details below.

| Table | Columns | Client access |
| --- | --- | --- |
| `work_embeddings` | `id`, `work_id`, `image_url`, `model`, `embedding vector(512)`, HNSW index | None |
| `capture_sessions` | `id`, `user_id`, `nonce`, `created_at`, `expires_at`, `used_at` | None |
| `captures` | `id`, `user_id`, `work_id`, `venue_id`, `session_id`, `captured_at`, `received_at`, `captured_on`, `status`, `score`, `reasons`, `signals` (no coordinates), `image_sha256`, `model`, `photo_path`, `photo_public` (default false) | Own rows, safe columns only; writes only through the Edge Function |
| `capture_location` | `capture_id`, `location geography`, `accuracy_m`, `purge_after` (captured_at + 30 days) | None. Purged daily by `purge_capture_locations()` (pg_cron) |
| `points_ledger` | `id`, `user_id`, `capture_id`, `rule`, `points`, `created_at` (append only) | Own rows |
| `provenance_events` | `id`, `work_id`, `capture_id`, `kind` (corroborate, challenge), `observed_status`, `cell`, `confidence` | None |
| `review_queue` | `id`, `kind` (missing_work, challenge, pending_capture, sensitivity), `capture_id`, `work_id`, `payload`, `status` | None |
| `capture_notes` | per `docs/specs/app-structure.md` section 10 | Own rows; insert only for own verified or pending captures |
| `device_attest_keys` | `key_id` (base64 sha256 of the key), `user_id`, `public_key` (SubjectPublicKeyInfo DER, base64), `counter`, `created_at` | None |
| `capture_fingerprints` | `capture_id`, `venue_id`, `model`, `embedding vector(512)`, `expires_at` (captured_at + 1 year), `matched_work_id`, `matched_similarity`, `matched_at` | None. See section 5a |

`venues` gains `geofence_m int default 150` (catalog column, not user data). Capture photos go to the private Storage bucket `captures`, path `{user_id}/{capture_id}.jpg`. Rejected captures keep no photo.

Points (decided by Salar 2026-12-14: for the visit, not each work). Written by `award_visit_points()`, called from `record_capture` and `confirm_capture` in the same transaction. A place is a venue, or the work itself for an outdoor work with no venue; a visit is one place on one NYC day (`captured_on`). The first scoring capture of a visit earns 20 (`visit`), the next four 5 each (`visit_capture`), then nothing more there that day (at most 40); later captures still save and go into exhibits. A return visit on another day scores again. Zero points for: pending (awarded on confirmation), sensitivity other than `none` (includes `needs_review`), flash, photo policy `prohibited`, the same work again on the same day. These do not use up one of the five. Rarity no longer multiplies points; it moves to collections. The response carries `place_scored` (captures scored at that place today, at most 5) so the result screen can say when the day's points there are in. Rows written under the old per-work rules stay in the append-only ledger.

## 5a. Works not in the catalog (decided by Salar 2026-12-14)

- **Goal:** a capture of a real work we do not know yet can still count once the work is in the catalog, without storing photos of unknown places.
- **User story:** I photograph a piece at a small gallery and Fuit says it doesn't recognize it. My profile lists it under "Not verified". Weeks later the gallery's works are added; my capture moves to "Not verified yet" with the work's title, a reviewer confirms it, and it becomes a verified capture with its points, dated the day I was there.
- **Data:** `capture_fingerprints` keeps the CLIP embedding of a capture rejected for `unrecognized` alone at a known venue. Never the photo, never coordinates. Deleted a year after the capture if nothing matched, and with the capture or account.
- **API (service role only):** `save_capture_fingerprint(capture_id, embedding, model)` from verify-capture; `late_match_fingerprints(min_similarity default 0.8)` at the end of the Embed catalog workflow, which moves matches to pending (`late_match`) and the review queue; `confirm_capture(capture_id)` from the SQL editor until there is a review screen, which verifies and awards points under the `record_capture` rules; `unrecognized_venues(min_people default 3, days default 90)` gives curators counts per venue.
- **Edge cases:** only public works (`on_view`, `outdoor`) at venues that have not opted out can match; captures with no venue (outdoor, away from any known work) keep nothing; a fingerprint matches at most once; spoofed, replayed, rate-limited or no-photo-venue captures never keep one.
- **Not in v1:** nothing users add goes on the map. Group corroboration of new works, and artists or owners claiming their own work with an ownership attestation (Kora), come after launch.
- **Acceptance:** `supabase/tests/fingerprints_test.sql` and the verify-capture tests.

## 6. Edge cases

| Case | Behavior |
| --- | --- |
| Location denied | Camera does not open; primer explains and links to Settings |
| Accuracy over 100 m indoors | Indoor mode (section 3) |
| Venue `prohibited` | Camera disabled at that venue with an explanation |
| Flash fired | Capture recorded, zero points, reason `flash` |
| Sensitive or needs_review work | Capture allowed where photography is permitted, zero points, context card instead of the points line |
| In-copyright work | Capture allowed; photo private; no catalog image unless licensed |
| Same photo uploaded twice | Hard fail `replayed_image` |
| Offline | Queued, pending at best, dropped after 24 h; field note saved with it and discarded if rejected. At most 20 queued (oldest dropped first), sent oldest first by the signed-in owner only (`app/src/lib/capture/queue.ts`). Stored in the app's cache folder, which device and cloud backups skip. Sign-out and account deletion clear it; sign-out warns first if captures are waiting |
| Repeat capture | Recorded, no points, result says "Captured again" |
| Embedder down | `capture-session` wakes the embedder when the camera opens and `verify-capture` waits up to 20 s. If it still fails: stored as pending with reason `embedder_unavailable` and sent to the review queue; a retry job that re-scores them is not built yet |

## 7. Acceptance criteria

1. No client role can select from `capture_location`, `work_embeddings`, `provenance_events`, `review_queue`, `capture_sessions`, `device_attest_keys` (pgTAP-style tests).
2. A user reads only their own captures and ledger rows, and cannot insert or update captures directly.
3. `purge_capture_locations()` deletes rows past `purge_after` and leaves the capture with its venue.
4. `record_capture` gives zero points for sensitive, needs_review, flash, prohibited, pending, and same-day repeat captures (one test each), and visit points: 20, then 5 for up to four more, then none at that place that day, again on a later day (`supabase/tests/visit_points_test.sql`).
5. `score.ts` unit tests cover each hard fail, each threshold boundary, and indoor mode.
6. Candidate search never returns works that are not on view or outdoor, or at opted-out venues.
7. The camera screen has no gallery path; flash is off; the uploaded JPEG has no EXIF (unit test on the strip helper).
8. Shutter to stamp under 8 s median on a mid-range iPhone on LTE (field test).

## 8. Tasks

| # | Agent | Task | Files | Depends on | Parallel |
| --- | --- | --- | --- | --- | --- |
| C1 | backend-engineer | Capture schema, RLS, `capture_candidates`, `match_embeddings`, `record_capture`, purge, tests | `supabase/migrations`, `supabase/tests`, `scripts/test-db.sh` | None | Goes first |
| C2 | verification-engineer | Embedder service (FastAPI + open_clip, Dockerfile) and catalog embedding workflow | `services/embedder`, `.github/workflows/embed-catalog.yml` | C1 schema | Yes |
| C3 | verification-engineer | `verify-capture` and `capture-session` Edge Functions, `score.ts`, Deno tests, CI job | `supabase/functions` | C1 | Yes |
| C4 | mobile-engineer | Camera screen, signals collector, upload client, offline queue | `app/src/app/camera.tsx`, `app/src/lib/capture` | C3 contract | Yes |
| C5 | mobile-engineer, ux-designer | Result screen: verifying, stamp, pending, rejected; field note sheet | `app/src/app/capture-result.tsx`, `app/src/components/capture` | C4 | After C4 |
| C6 | appsec-engineer | App Attest key registration and assertion verification | `supabase/functions/_shared/app-attest.ts` | C3 | Yes |
| C7 | release-engineer | Deploy functions and embedder from Actions; secrets list | `.github/workflows` | Host decision | After decision |
| C8 | appsec-engineer, privacy-engineer | Review C1 to C6; privacy labels for photos and precise location | | C1 to C6 | Before Dec 29 |
| C9 | verification-engineer | Field test at 3 venues, tune thresholds | `docs/field-test.md` | C7 | By Dec 31 |
