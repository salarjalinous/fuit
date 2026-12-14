# Fuit product requirements (PRD)

Status: v1.2, 2026-12-13, founder decisions recorded (section 10); app structure proposed (section 5.1). Owner: Salar. Ship target: live in the iOS App Store on **January 14, 2027** (32 days from this draft). Android follows after launch.

Items marked **(decided 2026-12-13)** were approved by Salar. Anything still marked **(founder decision)** is a proposal; per `AGENTS.md`, it needs sign-off before it is built.

## 1. Summary

Fuit is a location-based discovery game for real art in the physical world. You walk to a painting, statue, fossil, or mural, photograph it in the app, and Fuit confirms you were really there. Each confirmed capture is stamped **"[username] fuit hic, [date], [place]"**, after Jan van Eyck's 1434 signature on the Arnolfini Portrait ("Jan van Eyck was here").

Mission: get people to see real work in person in the age of AI, and build a trustworthy, crowd-corroborated record of where real pieces are.

| Decision | Choice |
| --- | --- |
| Platform at launch | iOS only (Expo / React Native, Android-ready code) |
| Launch city | New York City |
| Catalog | Open data: Met Open Access (public domain, on view), NYC Open Data public art, Wikidata |
| Backend | Supabase: Postgres + PostGIS + pgvector, Auth, Storage, Edge Functions |
| Map | Mapbox via `@rnmapbox/maps` |
| Recognition | Image embeddings, nearest neighbor, pre-filtered by geofence |
| Analytics | PostHog, privacy-safe config (section 8) |
| MVP | Capture + The Line, NYC map, Nulla Dies, profile, basic Theatrum, internal provenance log, Home with a daily brief, private field notes |
| Tabs at launch | Home, Explore, Capture, Social, Profile |
| Later | Strangers' activity and public notes (v1.1), Kora, public provenance views, other cities, museum partnerships |

## 2. Problem

1. **Attention has moved to screens and generated images.** People see more images of art than ever and less art in person. AI makes images free; presence is the scarce thing.
2. **Discovery is fragmented.** NYC has thousands of works on view and in public, spread across museum sites, city datasets, and Wikipedia. No single app says "what real art is near me right now?"
3. **Location records are thin.** Where a public work is, whether it is still on view, and whether it was moved or removed is often out of date. Nobody collects that evidence at scale.
4. **Existing options miss the motivation layer.** Museum apps are venue-bound guides. Location games reward presence but are about fictional content. Nothing rewards going to see real work.

Fuit's bet: a game loop (collect, streak, curate) applied to verified, real-world art visits.

## 3. Who it is for

| Persona | Who | What they want | What Fuit gives them |
| --- | --- | --- | --- |
| The Collector (primary) | 20 to 40, urban, plays location or collection games, visits museums a few times a year | A reason to go and something to show for it | Captures, rarity, streaks, city and museum completion |
| The Wanderer | Tourist or new resident in NYC | "What is worth seeing within 10 minutes of me?" | Map of on-view and outdoor works with short context |
| The Art Lover | Regular museum-goer, student, docent | Depth, a personal record of what they have seen | Theatrum exhibits, sources, provenance confidence |
| The Parent / teacher | Brings kids to museums and parks | Turn a visit into a quest | Collections and completion goals (social features off for under-18s at launch) |
| Later: The Artist | Independent and emerging artists | Showcase their own work | Kora (post-launch) |

Out of scope for launch: museums and venues as customers (partnerships come later; opt-out exists from day one).

## 4. Goals, non-goals, success metrics

**Goals for Jan 14**
1. A new user can find a nearby work, walk to it, capture it, and see a verified "fuit hic" stamp within 2 minutes of arriving.
2. Verification is trustworthy enough that a leaderboard is not embarrassing (spoofed captures are rare and catchable).
3. The app passes App Store review on first or second submission.
4. Zero violations of the art-side rules.

**Non-goals for Jan 14**: Android, public activity from strangers and public notes on works (v1.1), public provenance pages, Kora, in-app purchases, cities beyond NYC, gallery-level indoor positioning.

| Metric | Target (first 30 days) | Why |
| --- | --- | --- |
| Activation: first verified capture within 7 days of signup | 40% | Core loop works |
| D7 retention | 20% | Game loop pulls people back |
| Captures per weekly active user | 3+ | People actually go out |
| Verification auto-pass rate on genuine captures | 85%+ | Low friction |
| Confirmed false accepts (spoof or wrong work) | under 1% of captures | Trust |
| Median capture time (shutter to stamp) | under 8 s | Feels instant |
| Crash-free sessions | 99.5%+ | Store rating |
| Art-side rule violations | 0 | Non-negotiable |

## 5. Core features and MVP scope

| Feature | Internal name | MVP | Notes |
| --- | --- | --- | --- |
| Capture | Capture | Yes | In-app camera only |
| Verification engine | The Line | Yes | Image match + geofence + anti-spoofing, server-scored |
| Map of public works | Map | Yes | NYC, on-view and outdoor only |
| Points, streaks, collections | Nulla Dies | Yes | Sensitive works excluded from points |
| Profile | Profile | Yes | Captures, stats, settings, account deletion |
| User exhibits | Theatrum | Basic | First cut if behind schedule (moves to v1.1) |
| Provenance ledger | Provenance | Internal only | Logged, aggregated, never public at launch |
| Artist showcase | Kora | Later | Requires attestation and AI labels |
| Local art events feed | On now | Slim v1 if go on Jan 2, else v1.1 | Exhibitions and events near the user, refreshed nightly. Spec: `docs/specs/events-feed.md` |

| Home and daily brief | Home | Yes (proposed) | Sourced art-history quote or fact paired with a work on view in NYC. Spec: `docs/specs/app-structure.md` |
| Field notes | Field note | Yes, private (decided 2026-12-13) | Beli-style reaction to the visit after the stamp; rates the visit, not the art |
| Social feed | Social | Yes (decided 2026-12-13) | Friends only, venue and day, 24 h delay, App Store 1.2 tooling, remote kill switch |

### 5.1 App structure (proposed 2026-12-13)

After testing the first build, Salar asked for a Home tab that opens on a daily brief, plus Profile, Capture and exhibits, Social, and Explore tabs, and a separate artist mode. Full spec: `docs/specs/app-structure.md`.

| Tab | Contents | Release |
| --- | --- | --- |
| Home | Daily brief, streak, near you, community totals, recent captures | v1 |
| Explore | Map (moved here), list, venues, On now | v1 (On now gated Jan 2) |
| Capture | Works in range, camera, stamp, field note, Theatrum builder | v1 |
| Social | Friends' activity, profiles, follow requests | v1 (hidden by flag if safety tasks miss Jan 3) |
| Profile | Captures, capture map, Your eye taste profile, collections, exhibits, settings; Kora mode switch later | v1 (globe in v1.1, Kora later) |

**Screens at launch**: onboarding (3 cards + permission primers), sign in, Home, Explore (map, list, venue page, On now if go), work detail, works in range, camera, capture result, field note, Theatrum (list, editor, view), profile (capture map, Your eye, collections), settings (privacy, analytics opt-out, delete account).

**Engineering vs art tension, flagged:** the "Pokemon Go" framing pulls toward volume (capture everything, fast). The museum side pulls toward slow looking and context. Resolution: points reward the *visit* (one place, one day, at most five scoring captures), not shooting every piece, and the work detail screen shows context before and after capture. The capture result screen invites a second look ("Look closer: ...") with one sourced fact.

## 6. How it works

### 6.1 Core loop

1. Open the map, see works near you (pins clustered by venue).
2. Pick one, read a short card (title, artist, date, venue, why it matters, photo policy).
3. Walk there. When within range, the Capture button activates.
4. Photograph the work in the in-app camera.
5. The Line scores the capture. Verified: stamp, points, collection progress.
6. Add captures to a Theatrum exhibit. Come back tomorrow to keep the streak.

### 6.2 Capture flow

```mermaid
sequenceDiagram
  participant U as User
  participant A as App
  participant E as Edge Function (verify_capture)
  participant D as Postgres
  U->>A: Tap Capture on a work (or open camera at a venue)
  A->>A: Check foreground location permission, mock-location flag, photo policy
  A->>U: Camera (in-app only, flash forced off)
  U->>A: Shutter
  A->>A: Strip EXIF GPS, resize, collect signals (GPS fix, accuracy, motion trace, timestamps)
  A->>E: Upload image + signals (precise location, TLS)
  E->>D: Candidate works within geofence of the fix
  E->>E: Embed image, nearest neighbor among candidates, score
  E->>D: Write capture (status, score, matched work), provenance event, points
  E-->>A: Result: verified, pending, or rejected + reason
  A->>U: "salar fuit hic, 14 Jan 2027, The Met Fifth Avenue"
```

Edge cases:

| Case | Behavior |
| --- | --- |
| Location permission denied | Browse mode: map centered on a chosen neighborhood, no captures; primer explains why |
| Poor GPS indoors (accuracy above 100 m) | Allow match against all works in the venue the user is in or nearest venue; lower geo weight; may land in pending |
| Venue photo policy `prohibited` | Capture disabled at that venue with an explanation; check-in only, no points |
| Venue `no_flash` or flash detected | Flash is always off in-app; any flash signal earns zero points |
| Work flagged sensitive (human remains, sacred, contested) | Capture allowed for personal record where photography is permitted, zero points, context card shown. `needs_review` works earn no points until reviewed |
| In-copyright work (e.g. modern public sculpture) | Capture allowed; user photo stays private to the user by default; no catalog image shown unless licensed |
| Image matches a work outside the geofence | Rejected as "not here"; logged as a provenance challenge only if repeated by independent users |
| Image matches nothing | "We couldn't recognize this yet." Offered: report a missing work (goes to review queue, no points) |
| No network | Capture is queued with its signals and timestamp, verified on reconnect; stale queue (over 24 h) is rejected |
| Repeat capture of the same work | Allowed, recorded; no points the same day, and a later day's visit scores as a visit |

### 6.3 The Line (verification engine)

Named for Apelles proving his identity to Protogenes with a single line. Output: a confidence score from 0 to 1 plus reasons. Scoring runs server-side only; the client never decides.

| Signal | Source | Weight (initial, tune with data) |
| --- | --- | --- |
| Image similarity to matched work, and margin over runner-up | Embedding nearest neighbor (cosine) among geofenced candidates | 0.50 |
| Geofence: distance from work or venue boundary vs reported accuracy | GPS fix at shutter | 0.25 |
| Device integrity | iOS simulated-location flag, App Attest (decided), jailbreak heuristics | 0.10 |
| Capture integrity | In-app camera session token, shutter-to-upload time, motion trace showing a handheld phone | 0.10 |
| Behavior | Rate limits, impossible travel between captures, account age | 0.05 |

Thresholds: **0.80+ verified**, **0.50 to 0.80 pending** (counts provisionally; reviewed in batch or confirmed by later corroboration), **below 0.50 rejected** with a retry tip. Hard fails regardless of score: simulated location flag, gallery or replayed image, impossible travel (over 300 km/h between captures), over 60 captures in an hour.

Recognition approach: precompute embeddings for every catalog image (pgvector column on works), embed the capture with the same model, search only among works within the geofence (typically tens to a few thousand at a large museum). Model and host **(decided 2026-12-13)**: open CLIP-family model on a hosted GPU endpoint (provider to be picked in the recognition task), behind one Edge Function interface so it can be swapped.

Known limits: glare, glass cases, crowds, and 3D objects photographed from a new angle lower similarity. Mitigation: multiple reference images per work where licensed, and pending status instead of rejection.

### 6.4 Map

- Shows only works with `display_status in ('on_view', 'outdoor')` at venues that have not opted out. Enforced by RLS and filtered again in the app.
- The app sends a location rounded to 3 decimals (about 110 m) to `nearby_works(lat, lng, radius_m)`, radius capped at 5 km and 500 rows.
- Museum works sit at the building point; tapping a venue opens its list, grouped by gallery where known.
- Filters: kind (painting, sculpture, monument, installation, artifact, fossil), captured / not captured, open now (later).
- Private collections never appear, not even as aggregated heat.

### 6.5 Nulla Dies (points, streaks, collections)

From Apelles' motto "not a day without a line."

| Mechanic | Rule (initial) |
| --- | --- |
| Points | **For the visit, not each work (decided 2026-12-14).** A place is a venue, or the work itself for an outdoor work. The first verified capture at a place on a day earns 20; the next four earn 5 each; then that place earns nothing more that day (at most 40). Captures past the limit still save and can go into exhibits. A return visit on another day scores again. Rarity counts toward collections, not points |
| Variety bonus | Later: +10 for a new period or kind in a week |
| Streak | Counts consecutive weeks with at least one verified capture, plus a daily bonus inside the week **(decided 2026-12-13: weekly)** |
| Collections | Curated sets ("Met European Paintings highlights", "Central Park monuments"), venue completion, NYC borough completion |
| Zero points | Sensitive or `needs_review` works, flash, no-photo venues, restricted areas, pending captures until confirmed, the same work again on the same day, captures past five at a place in a day |

Points live in an append-only ledger so totals can be recomputed when rules change or a capture is revoked.

### 6.6 Theatrum (user exhibits, basic)

Named for Teniers' Theatrum Pictorium (1660), the first illustrated catalogue of a collection.

- A user builds an exhibit from works they personally captured: title, short intro, ordered list, a note per work.
- Exhibits display the licensed catalog image and metadata, with the user's own photo shown only to its owner, or publicly only if the user opts in per photo **(decided 2026-12-13)**. This keeps bystanders out of public view and avoids republishing photos of in-copyright works.
- Visibility: private by default, shareable by unlisted link **(decided 2026-12-13)**. No public directory, likes, or comments at launch.
- Cut line: if behind on Jan 2, Theatrum ships in v1.1 and the profile shows a plain capture list.

### 6.7 Provenance ledger (internal)

- Every verified capture writes a provenance event: work, coarse place (venue or 110 m cell), date, observed display status, confidence.
- Events corroborate the catalog (still here, still on view) or challenge it (not found, matched elsewhere, moved). Challenges only flip a work's status after independent corroboration and human review.
- Internal only at launch. Never shows individual users' trails. Any future public view shows aggregates with confidence and sources, never ownership or authenticity as fact.
- Private-collection data, if ever ingested, stays in tables with no client grants.

### 6.8 Profile and account

Username (shown in stamps), capture count, points, streak, collections, settings. Sign in with Apple and Google at launch (Apple 4.8 satisfied by Sign in with Apple). Email sign-in is not offered at launch; email one-time codes are a v1.1 option. In-app account deletion that deletes captures, photos, and ledger rows (App Store 5.1.1(v)). Analytics opt-out toggle.

### 6.9 Kora (later)

Artist showcase, named for the Corinthian maid in Pliny who traced her lover's shadow. Not in the MVP. Hard requirements when built: ownership attestation per work, a clear label on AI-generated work, separation from the verified-art catalog (Kora works are not captures of record).

## 7. Data model and API

Existing (PR 2, `supabase/migrations/20261213000000_public_catalog.sql`): `venues`, `works`, enums for display status, copyright, sensitivity, photo policy, and `nearby_works`. RLS exposes public rows only; the database rejects an image without a license.

Additions **(approved 2026-12-13; column details may change in implementation PRs)**:

| Table | Key columns | Client access |
| --- | --- | --- |
| `profiles` | `id` (auth user), `username` unique, `created_at`, `analytics_opt_out` | Own row read/write; username readable when shared |
| `work_embeddings` | `work_id`, `image_url`, `model`, `embedding vector(n)` | None (service role) |
| `captures` | `id`, `user_id`, `work_id`, `venue_id`, `captured_at`, `status` (verified, pending, rejected), `score`, `reasons jsonb`, `photo_path`, `photo_public` | Own rows read; insert only via Edge Function |
| `capture_location` | `capture_id`, precise `geography`, `accuracy_m`, `purge_after` | None. Precise point kept 30 days, then deleted; only `venue_id` (or `work_id` for outdoor works) remains **(decided 2026-12-13)** |
| `points_ledger` | `id`, `user_id`, `capture_id`, `rule`, `points`, `created_at` | Own rows read |
| `provenance_events` | `id`, `work_id`, `capture_id`, `kind` (corroborate, challenge), `observed_status`, `cell`, `confidence` | None (internal) |
| `exhibits`, `exhibit_items` | title, intro, visibility, share token; ordered `capture_id`, note | Owner read/write; shared via token RPC |
| `review_queue` | missing works, challenges, sensitivity flags | None (internal) |
| `daily_briefs` (proposed) | `publish_on`, `city`, `kind`, `body`, `attribution`, `source_citation`, `work_id` | Read published rows |
| `capture_notes` (approved 2026-12-13) | `capture_id`, `user_id`, `reaction`, `feelings`, `body`, `visibility` default private | Own rows only |

API surface (Supabase RPC and Edge Functions):

| Endpoint | Type | Purpose |
| --- | --- | --- |
| `nearby_works(lat, lng, radius_m)` | RPC (exists) | Map, coarse location |
| `work_detail(id)` | RPC | Card content and sources |
| `verify_capture` | Edge Function | Upload, score, write capture, ledger, provenance |
| `my_captures`, `my_stats` | RPC | Collection, profile |
| `exhibit_*` | RPC | Create, edit, reorder, share |
| `delete_account` | Edge Function | Full deletion, including storage |

Capture photos go to a private Storage bucket keyed by user, EXIF GPS stripped before upload.

## 8. Analytics: PostHog

Recommendation: use PostHog Cloud (US region) with the React Native SDK. Product analytics, funnels, retention, and feature flags in one tool, with an open-source self-host exit if needed. Check the current free tier before signup; launch volume should fit it. Approved by Salar 2026-12-13.

Privacy-safe configuration (all required):

| Setting | Value | Why |
| --- | --- | --- |
| `disableGeoip` | `true` | No IP-derived city or coordinates in events |
| Session replay | Off at launch | Camera and map screens could leak location and bystanders |
| Touch autocapture | Off; screens on | Explicit events only |
| `before_send` | Drop any property named like `lat`, `lng`, `location`, `coords`, `address` | Belt and braces: no precise location in events, ever |
| Location in events | Only `venue_id` or borough | Enough for funnels |
| Identify | Supabase user id only, no email or name | Minimize personal data |
| Opt-out | Toggle in settings calls `optOut()` | User choice; disclosed in privacy labels |

Core events: `onboarding_completed`, `permission_location_result`, `work_opened`, `capture_started`, `capture_result` (status, score bucket, reason, venue_id), `points_awarded`, `streak_extended`, `exhibit_created`, `exhibit_shared`, `account_deleted`.

App Store privacy label impact: "Product Interaction" and "Identifiers (User ID)" linked to the user, used for analytics, not for tracking. No ATT prompt needed since no cross-app tracking.

## 9. Privacy, safety, art-side rules

| Rule | Where it is enforced |
| --- | --- |
| Never expose privately held works | RLS on `works`; app filters again; tests in `supabase/tests` |
| Corroboration is evidence, not title | Copy review; UI shows confidence and sources, never "owned by" or "authentic" |
| Open-access images with license | DB constraint `image_requires_license`; seed filters public domain |
| Venue rules and opt-out | `photo_policy`, `opted_out` in RLS and capture rules; no flash, no restricted areas |
| Sensitive objects: no points, context instead | `sensitivity` enum, default `needs_review`; points rules; seed flagger routes to human review |
| Kora attestation and AI labels | Required before Kora ships |
| Foreground location only | Background modes blocked in `app.json` |
| Coarse location for the map | Client rounds to 3 decimals |
| Precise location only for verification | Stored separately, purged after 30 days, venue kept |
| Photos may contain bystanders | Private by default, no face recognition, opt-in public display |

Also required for submission: privacy policy and terms at fuit.app, privacy labels, permission primers, account deletion, content reporting for user text (exhibit titles and notes).

## 10. Milestones, risks, open decisions

| Date | Milestone |
| --- | --- |
| Dec 20 | Map with seeded NYC works on a phone (dev build) |
| Dec 28 | First external TestFlight build |
| Dec 29 | End-to-end capture with The Line on TestFlight |
| Jan 2 | Theatrum go / no-go |
| Jan 5 | Feature freeze, App Store submission |
| Jan 14 | Live in the App Store |

| Risk | Mitigation |
| --- | --- |
| App Store rejection (location, account deletion, 4.8, metadata) | Submit Jan 5 leaving room for one resubmission; ship-review checklist in `.claude/skills/fuit-standards` |
| Recognition accuracy on glass, glare, 3D works | Geofence narrows candidates; pending status; multiple references; field test at 3 venues by Dec 31 |
| Indoor GPS too weak for geofence | Building-level geofence with accuracy allowance; image match carries more weight indoors |
| Spoofing and leaderboard abuse | Server scoring, hard fails, rate limits; no public leaderboard until fake-capture checks are proven on real data (decided) |
| Catalog gaps (outdoor art, display status drift) | NYC Open Data + Wikidata seed; review queue; provenance challenges |

Founder decisions (2026-12-13):

| # | Question | Answer |
| --- | --- | --- |
| 1 | Capture and user data model (section 7) | Approved |
| 2 | Precise location retention | 30 days, then venue only |
| 3 | Sign-in methods | Apple + Google only at launch; email one-time codes possible in v1.1 |
| 4 | Embedding model and host | Open CLIP-family model on a hosted GPU endpoint |
| 5 | Streak cadence | Weekly, with daily bonuses |
| 6 | Theatrum visibility | Private, shareable by unlisted link |
| 7 | User photos in shared exhibits | Opt-in per photo; licensed catalog image otherwise |
| 8 | App Attest | Yes |
| 9 | Public leaderboard | Not until fake-capture checks are proven |
| 10 | NYC field testers | Salar, his brother, friends |
| 11 | PostHog | Approved, config in section 8 |


Open founder decisions from the app structure review (2026-12-13), details in `docs/specs/app-structure.md`:

| # | Question | Recommendation |
| --- | --- | --- |
| 12 | Social tab at launch or v1.1 | **Decided 2026-12-13: at launch.** Friends only, with App Store 1.2 tooling and the safety defaults in `docs/specs/app-structure.md` section 7 |
| 12a | Social safety defaults and data model (`follows`, `blocks`, `content_reports`, profile visibility) | **Decided 2026-12-13: approved as specced** |
| 12b | Launch moderator | **Decided 2026-12-13:** Salar plus one backup, email alert per report |
| 13 | Field note shape and `capture_notes` table | **Decided 2026-12-13:** rate the visit, not the art. Visit reaction (Moved me / Glad I saw it / Not for me) plus feelings and text, private; no star ratings on artworks. `capture_notes` approved |
| 14 | Public per-work stats (`work_stats`) | Capture counts and, at 10+ notes, aggregate reactions; no rankings |
| 15 | Minimum age for social features | **Decided 2026-12-13:** 18+ at first, via Declared Age Range |

## 11. Planned after launch

- **v1.1 (Feb 11)**: strangers' activity and public notes on works with moderation, capture globe.
- **Later**: Kora artist mode as a Profile mode switch, LLM-written taste profile.
- **Local events feed** (requested 2026-12-13): exhibits, art shows, and openings near the user, gathered from web sources and user entries. Specified in its own PRD.
