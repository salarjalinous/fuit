# Decision log

Format: decision, alternatives, why, reversibility. Newest first. "Proposed" entries need founder sign-off.

## 2026-12-14 Sign in with Apple first, sessions in encrypted device storage, profiles with username
- **Decision:** Native Sign in with Apple through `expo-apple-authentication`, exchanged with `signInWithIdToken` (hashed nonce, no name or email scopes). Google follows (decided 2026-12-13: Apple and Google only). Sessions persist with the Supabase-recommended `LargeSecureStore` (AES key in Keychain, ciphertext in AsyncStorage). `profiles` row created by trigger on sign-up; the user picks a username (3 to 20 of a-z, 0-9, underscore, reserved names blocked) that signs every stamp. `delete-account` Edge Function removes photos then the auth user; rows cascade, provenance evidence keeps no user link.
- **Alternatives:** Requesting name and email from Apple (not needed); plain AsyncStorage (tokens unencrypted); username generated automatically.
- **Why:** Least personal data, App Store 4.8 and 5.1.1(v) covered, and the username is the only identity Fuit shows.
- **Reversibility:** Medium. Providers can be added; usernames become part of users' records.

## 2026-12-13 Capture schema and The Line run server side, in Postgres plus one Edge Function
- **Decision:** Captures, precise location, points ledger, provenance events, review queue, field notes, camera sessions, App Attest keys, and reference embeddings (pgvector, 512 dims, HNSW) as specified in `docs/specs/capture.md`. Every write goes through `record_capture`, callable only by the service role from the `verify-capture` Edge Function. Precise location sits in `capture_location` with no client grants and is purged daily 30 days after capture (pg_cron). Candidate and global matching filter to on-view and outdoor works at venues that have not opted out. Camera sessions (one-time nonce, 5 minutes) prove an in-app capture; offline captures cannot be better than pending.
- **Alternatives:** Client-side matching (untrustworthy); a separate vector database (another vendor); scoring inside SQL (harder to test and tune).
- **Why:** Matches the approved data model and retention decision, keeps every art-side and location rule in the database where tests can hold it, and keeps scoring in one pure, unit-tested TypeScript module.
- **Reversibility:** Medium. Tables are additive; thresholds and weights are constants.

## 2026-12-14 Embedding model runs on Modal CPU (decided by Salar)
- **Decision:** Open CLIP ViT-B/32 (`laion2b_s34b_b79k`) behind a small `POST /embed` HTTP service on Modal CPU, scaling to zero during testing; one warm container is optional at launch (about $45/month). Chosen by Salar 2026-12-14. Catalog embeddings are computed in GitHub Actions. `Deploy embedder (Modal)` deploys and sets the Supabase function secrets.
- **Alternatives:** GPU endpoint (the original plan); Google Cloud Run CPU; Supabase Edge Function running ONNX (memory and CPU limits too tight).
- **Why:** One photo embeds in well under a second on CPU, so a GPU adds cost without speed that matters at launch volume. The interface keeps the host and model swappable; the model name is stored with every embedding.
- **Reversibility:** Easy. Swap the URL; changing the model means re-embedding about 2,000 images.

## 2026-12-13 Brand fonts bundled with `@expo-google-fonts`
- **Decision:** EB Garamond (400, 400 italic, 500) and Hanken Grotesk (400, 500, 600) load from `@expo-google-fonts/*` subpath imports in `app/_layout.tsx`, before the splash screen hides. A font load error falls back to system fonts instead of blocking launch.
- **Alternatives:** Download fonts at runtime; copy TTFs into `assets/fonts`; iOS system serif.
- **Why:** Offline from first launch, no extra network call, OFL licensed, and only the six weights we use are bundled.
- **Reversibility:** Easy.

## 2026-12-13 Map falls back to NYC; EAS Update for JS fixes
- **Decision:** The map searches 1.5 km around the user, then 5 km, then 5 km around Midtown, and says so when it falls back, so testers outside the seeded area still see works. `expo-updates` with channels per build profile and `runtimeVersion` policy `appVersion`, so JS-only fixes ship with `eas update` instead of a rebuild.
- **Alternatives:** Viewport-based queries (better, belongs with the map redesign); rebuilding for every fix.
- **Why:** Field testers are not all near the Met, and a rebuild costs about 20 minutes per fix.
- **Reversibility:** Easy.
## 2026-12-13 Visual direction: "Logbook" with a night dark mode
- **Decision:** Chosen by Salar 2026-12-13. Light paper ground, ink text, one oxide accent, EB Garamond titles with Hanken Grotesk UI, pen-and-ink line art. Dark mode uses the "Night chart" surfaces with a lifted accent. Palettes in `app/src/constants/design-concepts.ts`; rationale in `docs/design/visual-concepts.md`.
- **Alternatives:** "Night chart" (near black, Co-Star-like); "Strata" (sand, umber, lapis).
- **Why:** Least color shift on artworks, best sunlight legibility, least like Co-Star. All fonts are free (OFL).
- **Reversibility:** Easy before screens are built on it; tokens are one file.

## 2026-12-13 Public client keys live in `app/eas.json`
- **Decision:** The Mapbox default public token (`pk.`) and the PostHog project key (`phc_`) are committed in the `base` build profile env in `app/eas.json`. The Supabase URL and publishable key (`sb_publishable_`, RLS-limited) sit there too. Server keys (Supabase secret key, DB URL) stay in GitHub Actions secrets only. Expo project: `salars-team/fuit`.
- **Alternatives:** All public keys in EAS environment variables only.
- **Why:** These keys are public by design and are readable from any shipped binary; committing them removes a manual dashboard step and keeps builds reproducible. Abuse risk is quota use, capped by the free tiers and mitigated by rotating the token.
- **Reversibility:** Easy: rotate the key and move it to EAS env vars.

## 2026-12-13 Database migrations deploy through a manual GitHub workflow
- **Decision:** `Deploy database` workflow runs `supabase db push` (CLI pinned to 3.6.0) against the hosted project using the `SUPABASE_DB_URL` secret (session pooler, IPv4). Dry run by default; "Apply" must be checked. Applied versions are tracked in `supabase_migrations.schema_migrations`.
- **Alternatives:** Pasting SQL in the dashboard editor; `supabase link` with an access token; Supabase GitHub integration (branching, paid).
- **Why:** No SQL copy-paste, no secrets on laptops, each migration runs once, and the founder only adds one secret.
- **Reversibility:** Easy. The migrations folder is plain SQL that any tool can apply.

## 2026-12-13 PostHog wired through `src/lib/analytics`
- **Decision:** One wrapper module creates the client from `EXPO_PUBLIC_POSTHOG_KEY` with the PRD section 8 settings (`disableGeoip`, no session replay, no touch or automatic screen capture, `identified_only` profiles) and a `before_send` hook that strips location-like keys at any depth, including person properties. Screens are sent as route paths without params. No key means no analytics.
- **Alternatives:** PostHogProvider with an inline key and default autocapture.
- **Why:** Privacy rules live in one tested place; vendor swap stays a one-module change.
- **Reversibility:** Easy.

## 2026-12-13 Events feed: slim v1 gated on Jan 2, built on venue feeds
- **Decision:** Salar chose a slim read-only "On now" feed for v1 (spec `docs/specs/events-feed.md`), shipped behind a flag only if capture and Theatrum are on track at the Jan 2 go/no-go; otherwise it ships in v1.1 (Feb 11, 2027). Slim scope: venue feeds and NYC Parks only, no web search, no submissions. Salar approved the events data model (spec section 5) as written on 2026-12-13, including the submission and report tables for a later phase. Nightly Supabase Cron ingestion from venue iCal/RSS/JSON-LD feeds and NYC Open Data; web search only discovers leads that must be confirmed on the venue's own page. Pull to refresh reads stored results. Images only with a recorded license; otherwise a typographic card. User submissions come in a later phase with moderation and a DMCA agent.
- **Alternatives:** Full feature in v1; v1.1 only (Claude's recommendation); live web search on every refresh; scraping flyers and aggregator sites; Eventbrite (public search API shut down in 2019) or the Artsy public API (being retired).
- **Why:** Gives the Wanderer persona a reason to open the app at launch while the Jan 2 gate and the flag protect the capture milestone. Official feeds are more accurate and legally safer than scraping. Flyers and venue prose are copyrighted.
- **Reversibility:** Easy until the events migration lands; the schema is additive and isolated from captures and users.

## 2026-12-13 Founder decisions on the PRD
- **Decision:** Approved: capture/user data model (PRD section 7); precise capture location kept 30 days then reduced to venue only; Sign in with Apple + Google only at launch (no email/password; email one-time codes possible in v1.1); open CLIP-family embeddings on a hosted GPU endpoint; weekly streaks; Theatrum private with unlisted links; user photos public only by per-photo opt-in; App Attest; no public leaderboard until anti-spoofing is proven.
- **Alternatives:** Listed per item in `docs/PRD.md` sections 6 to 10.
- **Why:** Privacy by default and launch scope. Email/password deferred: it adds password handling, reset email delivery, and abuse handling for little gain at launch.
- **Reversibility:** Retention and streaks are easy to change. Data model is medium. Auth providers can be added later; removing one after launch strands accounts.

## 2026-12-13 PostHog for product analytics (approved)
- **Decision:** PostHog Cloud (US) via the React Native SDK, with GeoIP disabled, session replay off, touch autocapture off, a `before_send` filter that drops location-like properties, user id only for identify, and an in-app opt-out. Details in `docs/PRD.md` section 8.
- **Alternatives:** Firebase Analytics, Amplitude, Mixpanel, Supabase-only event table.
- **Why:** Funnels, retention, and feature flags in one tool; open source with a self-host exit; config gives us no precise location in events.
- **Reversibility:** Easy. Events go through one wrapper module; swapping vendors means changing that module.

## 2026-12-13 Agent team as in-repo Claude Code agents plus one standards skill
- **Decision:** 24 agents in `.claude/agents/` (chief of staff, 7 department heads, 16 specialists) and a shared `fuit-standards` skill holding the rules, org chart, ship review, and risk register. Legal, sensitivity, and trust and safety reviewers are read-only. CI job `agents` validates names, reporting lines, the org chart, tool limits, and the no-em-dash rule.
- **Alternatives:** A user-level plugin like the studio plugins; one large CLAUDE.md; a flatter team of about 10.
- **Why:** In-repo files load in every session and every agent's thread on this repo with no install step, and change through pull requests. The headcount covers the launch risks specific to location, camera, user photos, and AI verification without duplicate roles. Subagents cannot start subagents, so heads plan and the main session dispatches.
- **Reversibility:** Easy. Text files only; no runtime or data impact.

## 2026-12-13 Bundle identifier `app.fuit.mobile` (proposed)
- **Decision:** iOS bundle ID and Android package `app.fuit.mobile`, matching the recommended `fuit.app` domain.
- **Alternatives:** `com.fuithic.app`, `com.<founder>.fuit`.
- **Why:** Reverse-domain of a domain we intend to own.
- **Reversibility:** Free to change until the first store upload; permanent after. Confirm before the first EAS build.

## 2026-12-13 Map query location is coarsened to about 110 m
- **Decision:** The device rounds its position to 3 decimals before calling `nearby_works`. No user location is stored by this PR.
- **Alternatives:** Send precise location; query by map viewport only.
- **Why:** Privacy by default. 110 m is enough to load works within 1.5 km.
- **Reversibility:** Easy (one function, `coarsen`).

## 2026-12-13 Public catalog schema v1 (proposed)
- **Decision:** `venues` and `works` with PostGIS `geography(point)`, enums for display status, copyright, sensitivity, photo policy. RLS exposes only on-view and outdoor works at non-opted-out venues. Raw source records are hidden from clients by column grants. `nearby_works(lat, lng, radius_m)` caps radius at 5 km and 500 rows.
- **Alternatives:** One table with JSON metadata; separate private-provenance table now.
- **Why:** Enforces art-side rules 1, 3, 4, 5 in the database, not just the app. Captures, users, and provenance events are deliberately left out until the location-retention decision.
- **Reversibility:** Medium. Additive changes are easy; renaming enums later needs a migration.

## 2026-12-13 Museum works use the venue point
- **Decision:** Each museum work's location is its building's point; gallery numbers are stored separately.
- **Alternatives:** Per-gallery coordinates.
- **Why:** No open source gives gallery coordinates; geofencing at building level is enough for the MVP. Verification will lean on image match inside the building.
- **Reversibility:** Easy (update `works.location`).

## 2026-12-13 Seed pipeline runs in GitHub Actions
- **Decision:** `seed/` scripts run in a manual workflow that uploads output plus a sensitivity review CSV, and loads Supabase only when asked.
- **Alternatives:** Run from the dev container; run from a Supabase Edge Function.
- **Why:** The dev container's network blocks museum APIs. Actions keeps the service role key out of laptops and agents.
- **Reversibility:** Easy.

## 2026-12-13 Met: public-domain, on-view works only
- **Decision:** Keep Met objects with `isPublicDomain` and a gallery number. Image license recorded as CC0.
- **Alternatives:** Include in-copyright on-view works without images.
- **Why:** Recognition needs reference images we are allowed to use. Simpler rights story for launch.
- **Reversibility:** Easy (filter in `seed/src/met/map.ts`).

## 2026-12-13 Mapbox through `@rnmapbox/maps`
- **Decision:** Mapbox maps via `@rnmapbox/maps` with a public token in `EXPO_PUBLIC_MAPBOX_TOKEN`. No secret download token needed anymore.
- **Alternatives:** `react-native-maps` (Apple/Google maps, no account), MapLibre.
- **Why:** Matches the plan; custom styling for an art map. Free tier covers launch scale.
- **Reversibility:** Medium. The map is isolated in `app/src/components/works-map.tsx`.

## 2026-12-13 Expo SDK 58, dev builds, Expo Router
- **Decision:** Expo SDK 58 default template trimmed to two tabs (Map, Profile). Development builds via EAS, not Expo Go.
- **Alternatives:** Bare React Native; Expo Go only.
- **Why:** Mapbox and capture need native modules. EAS builds iOS without a Mac.
- **Reversibility:** Hard after launch, easy now.

## 2026-12-13 Four native tabs at launch, Social fifth in v1.1 (proposed)
- **Decision:** Tab bar is Home, Explore, Capture, Profile at launch; Social joins as the fifth tab in v1.1. Capture is a tab that opens on works in range; Theatrum building lives there. The map moves to Explore. Kora is a Profile mode switch. Spec: `docs/specs/app-structure.md`.
- **Alternatives:** Five tabs with Social at launch; raised center camera button; separate Exhibits tab; Kora as a tab.
- **Why:** iOS caps tab bars at five and `NativeTabs` has no raised button; HIG treats tabs as places. Social adds App Store 1.2 moderation, age gating and location-exposure work that does not fit before the Jan 5 freeze.
- **Reversibility:** Easy. Tabs are one file (`app/src/components/app-tabs.tsx`).

## 2026-12-13 Field notes rate the visit, not the artwork (decided by Salar)
- **Decision:** After a capture, an optional field note records a reaction to the visit, up to three feeling words, how it was shown, and 280 characters of text. Private by default. No star ratings on artworks. Sensitive works get a context prompt only.
- **Alternatives:** Beli-style 1 to 5 scores on the work; scores on piece, showing and setting.
- **Why:** Scoring artworks turns art into a ranked product and pushes popularity into rarity and points. Rating the visit keeps the Beli loop and the art-side rules.
- **Reversibility:** Medium once notes exist (columns can be added; changing meaning of stored ratings is hard).

## 2026-12-13 Social ships at launch, friends only (decided by Salar)
- **Decision:** The Social tab ships Jan 14 as the fifth tab: activity from approved followers only, venue and day, at least 24 h after capture, with report, block, text filter, moderation queue, terms acceptance and an age gate. Strangers' activity and public notes wait for v1.1. A remote flag can hide the tab.
- **Alternatives:** Social in v1.1 (recommended by the team); public activity at launch.
- **Why:** Salar wants the social loop at launch. Friends only plus the delay keeps the location-exposure and App Store 1.2 risk small enough to build before Jan 5.
- **Reversibility:** Easy to hide (flag); data model additions are hard to remove once users have follows.

## 2026-12-13 Embedder: one CPU image for any host, catalog embedded in Actions
- **Decision:** `services/embedder` is a FastAPI + open_clip (ViT-B-32, `laion2b_s34b_b79k`) service in a plain python:3.12-slim Docker image with CPU torch and weights baked in. `modal_app.py` deploys the same image on Modal (2 CPU, 4 GiB, scale to zero); any container host can run it unchanged. The model id is one constant shared by the service and the catalog job. The catalog is embedded by a manual Actions workflow that upserts `work_embeddings` with the service role and skips pairs already embedded for the model.
- **Alternatives:** Modal-only image definition; GPU inference; embedding the catalog through the HTTP service; a pgvector-side embedding extension.
- **Why:** The host is still a founder decision, so the image must not lock us in. ViT-B-32 on 2 CPUs is fast enough for one capture at a time. Embedding the catalog locally in the job avoids paying the service for batch work and keeps the service role key in Actions only.
- **Reversibility:** Easy. Swapping the host is a deploy change; swapping the model means changing `MODEL_ID` and re-running the workflow.

## 2026-12-13 Five-tab app shell: root stack, tab group, PostHog kill switch for Social
- **Decision:** `app/src/app/_layout.tsx` is a root `Stack` (fonts, analytics, theme) holding the `(tabs)` group, pushed screens such as `work/[id]`, and the capture flow's full-screen modals (`camera`, `capture-result`, owned by the capture thread). Tabs live in `app/src/app/(tabs)/` with SF Symbol icons. The Social tab hides when the PostHog flag `hide-social-tab` is on, read through the existing analytics client, so no update is needed. Screens that need an account use `app/src/lib/preview/data.ts` and say "Sample until sign-in arrives" until auth and captures land.
- **Alternatives:** Tabs at the root with the camera as a tab route (no modal over the tab bar); a Supabase config table for the flag; custom PNG tab icons now.
- **Why:** Modals above the tab bar need a stack at the root. PostHog is already approved and in the app, so the flag adds no vendor. SF Symbols are native and thin; custom line-drawn icons can replace them later in one file without a native rebuild.
- **Reversibility:** Easy. The flag is one module (`lib/flags/social.ts`); icons and preview data are isolated.

## 2026-12-14 Publish OTA updates from GitHub Actions on merge
- **Decision:** `.github/workflows/ota-update.yml` runs `eas update --channel preview` on every push to main that touches `app/`, after the unit tests, using the `EXPO_TOKEN` repository secret. It skips cleanly while the secret is missing. It can also be run by hand.
- **Alternatives:** Salar runs `eas update` from his Mac after each merge; EAS Workflows on expo.dev.
- **Why:** Threads cannot reach expo.dev from their sandbox, and Salar should see merged work by reopening the app. Keeps CI in one place (GitHub).
- **Reversibility:** Easy: delete the workflow or the secret. Production channel updates stay manual until launch.

## 2026-12-14 Theatrum tables, unlisted share links, and daily briefs in the database
- **Decision:** `exhibits` and `exhibit_items` are owner-only (RLS). Items can only reference the owner's own verified captures. Sharing sets `visibility = 'link'`, and a trigger creates a random 24-hex `share_token` (clients can never write it; turning sharing off deletes it, so an old link dies). `shared_exhibit(token)` is a security definer function that returns catalog data only (title, intro, curator username, notes, work and venue fields) for works still on view and not sensitive: no capture photos, dates, or user ids. `daily_briefs` holds curated briefs per city and day; clients read only approved briefs whose work is public, licensed and not sensitive, through `todays_brief(city, date)`. Brief content lives in `seed/briefs/nyc.json` as drafts until chief-curator approves each one; the seed workflow loads it after the catalog. The app keeps the bundled brief as a fallback.
- **Alternatives:** Public exhibit pages keyed by exhibit id; a public flag on exhibits; storing briefs in the app bundle only.
- **Why:** Decided 2026-12-13 that Theatrum is private plus unlisted link. A random token that can be revoked is the smallest sharing surface, and stripping dates and photos keeps a shared exhibit from becoming a location trail. Briefs in the database can be fixed or replaced without an app update, and RLS enforces the art-side rules a second time.
- **Reversibility:** Medium. The tables are new and additive; once users have shared links, changing the token scheme breaks those links.

## 2026-12-14 Social v1 safety core: closed tables, function-only access, one-way age band
- **Decision:** `follows`, `blocks`, `content_reports`, `moderation_actions` and `blocked_terms` are closed to clients. The app uses security definer functions that act only as `auth.uid()`: `find_user` (exact username only), `request_follow`, `respond_follow`, `end_follow`, `block_user`, `unblock_user`, `my_connections`, `friends_activity`, `report_content`, `report_user`, `accept_terms`, `set_age_band`. Social needs a username, an `18_plus` age band and accepted terms on both sides. `friends_activity` returns venue and calendar day only, for accepted follows, captures at least 24 h old, not hidden, public and non-sensitive works, venues not opted out, and no block either way. The age band can be set once and then only lowered from the app. A text filter trigger checks usernames, bios, exhibit titles, intros and notes against `blocked_terms`. Follow requests are capped at 50 a day and reports at 20 a day.
- **Alternatives:** RLS policies on the tables with direct client queries; prefix search for usernames; a client-side only age check.
- **Why:** Functions make the friends-only, delay and block rules impossible to bypass with a crafted query, and exact-match search slows scraping and stalking (spec section 7). The one-way age band stops a minor from flipping to 18+ in the app.
- **Reversibility:** Medium. Functions can change freely; follow and block rows become user data once people use Social. The age gate is self-declared until Apple's Declared Age Range module ships in a native build; `blocked_terms` must be filled by trust and safety before launch.

## 2026-12-14 App Attest: in-house verifier, capture-session nonce as the challenge
- **Decision:** iOS devices register an App Attest key once per account (`register-attest`), using a one-time capture-session nonce as the attestation challenge, and sign each capture with an assertion over `nonce || sha256(stripped photo) || sha256(raw signals)`. The assertion moves from inside `signals` to its own multipart field `app_attest`, because it cannot sign a hash of a string that contains it. Verification (`supabase/functions/_shared/app-attest.ts`) has no third-party dependencies: a strict CBOR subset reader, a strict DER subset reader, the Apple App Attestation Root CA pinned in code (SHA-256 `1cb9823b...c932`), and WebCrypto for every signature. Public keys are stored as SubjectPublicKeyInfo DER (base64) in the existing `device_attest_keys` table; no migration. The counter advances by compare-and-set, so a replayed or concurrent assertion is invalid. The app uses `@expo/app-integrity` (Expo SDK 58 module), loaded lazily so Android, simulators and older binaries capture unattested. The app ships the production App Attest entitlement; `APP_ATTEST_ALLOW_DEV` stays off.
- **Alternatives:** `@std/cbor` plus `@peculiar/x509` (std CBOR 0.1.10 silently truncates byte strings and ignores trailing bytes; peculiar pulls about ten packages including a global `reflect-metadata` polyfill into a security path); a new `attest_challenges` table (a second nonce store with the same expiry and one-time rules as capture sessions); keeping the assertion inside `signals` with a canonical re-serialization on the server (fragile, any key-order difference breaks it); Apple's fraud-metric receipts now (not needed for launch).
- **Why:** The checks Apple asks for touch only fixed structures, so a small reader is easier to audit than a dependency tree. Verified against real iPhone attestation and assertion fixtures from the MIT `node-app-attest` package and against an impostor root. Reusing capture sessions keeps the data model unchanged and inherits their rate limit (30 per 10 minutes).
- **Reversibility:** Easy. Swapping in a library touches one file; dropping App Attest means `verifyAttest` returns unavailable again (captures cap at pending). The `app_attest` field change is backward compatible with builds that never sent one.

## 2026-12-14 Offline capture queue in the app's document directory
- **Decision:** A capture whose upload fails for lack of a connection is saved by `app/src/lib/capture/queue.ts`: the re-encoded JPEG (no EXIF) and one JSON record (signals including the precise fix, shutter time, user id, optional field note) in `Paths.document/capture-queue`, through the expo-file-system SDK 58 `File`/`Directory` API. Items expire 24 h after the shutter, the queue holds at most 20 (the oldest goes first), and each item is deleted after upload or expiry. Queued captures always send `session_id: null`, so the server caps them at pending. The queue flushes oldest first on app start, foreground, sign-in, and after a capture goes through; it stops at the first network error and sends only the signed-in owner's items. Field notes are saved after upload and discarded on rejection. Account deletion clears the queue. `useProfile` now falls back to the last loaded profile (AsyncStorage, public fields only) on a network error, so the camera opens offline.
- **Alternatives:** Cache directory (iOS may purge it while items wait); AsyncStorage or SQLite with the photo as base64 (bloats storage meant for small values, new dependency for SQLite); no queue (the photo is lost offline); attaching a fresh session at upload time (would let a later session vouch for an old photo).
- **Why:** Files are the natural home for a 1024 px JPEG, the module is already installed, and one JSON per item keeps writes atomic enough without a database. 24 h matches the capture spec and bounds how long a precise fix sits on the phone.
- **Reversibility:** Easy. The queue is one module with no server changes; deleting the directory removes every trace. Open: the document directory is included in iCloud and device backups, so a backup taken while an item waits can hold its photo and fix; excluding the folder from backup needs a native flag the installed API does not expose. Resolved in the C8 entry below: the queue moved to the cache folder.

## 2026-12-14 Google sign-in through Supabase OAuth in the browser sheet (decided by Salar: Google on iPhone too)
- **Decision:** Google sign-in on iPhone and Android uses `supabase.auth.signInWithOAuth` with PKCE (`flowType: 'pkce'`), opened in `expo-web-browser`'s auth session (ASWebAuthenticationSession on iOS, Custom Tabs on Android), redirecting to `fuit://auth/callback`; the app swaps the one-time code with `exchangeCodeForSession`. One Google OAuth client (Web application) lives in the Supabase Google provider. Email sign-in is turned off in Supabase.
- **Alternatives:** Native `@react-native-google-signin` with `signInWithIdToken` (the free version cannot pass a nonce on iOS, so Supabase rejects the token unless nonce checks are skipped; the paid Universal edition adds cost and a native module); keeping Google for Android only (Salar chose both).
- **Why:** No native module, no new cost, works in the current build without App Store changes, and the PKCE code is useless to anyone who intercepts the redirect. Apple guideline 4.8 stays satisfied because Sign in with Apple is offered next to Google.
- **Reversibility:** Easy. Swapping to the native SDK later only replaces `lib/auth/google.ts`; accounts are keyed by the Google identity in Supabase either way.

## 2026-12-14 Social age check uses Apple's Declared Age Range, with the plain question as fallback
- **Decision:** On iOS 26 and later the Social age gate asks Apple's Declared Age Range through Expo's own `expo-age-range` (thresholds 13 and 18). Only a declared lower bound of 18 or more sets `18_plus`. On older iOS, Android, web, or when the user declines, the app asks "Are you 18 or older?" instead. The band still goes through `set_age_band`, which can only lower it.
- **Alternatives:** The plain question only; community Nitro modules for the same API.
- **Why:** The spec names Declared Age Range, and it shares a range, never a birth date. The Expo module is maintained with the SDK. We skip it below iOS 26 because there it reports an adult for everyone.
- **Reversibility:** Easy. One screen and one helper; the native module and entitlement ship in the same new build as App Attest.

## 2026-12-14 Social hardening after the S9 threat review
- **Decision:** Friends' activity is released at New York midnight two calendar days after the capture (and never under 24 h), and only for works on view indoors; outdoor works never appear because their point ties a person to a place. Lookups, follow requests, reports, activity reads and username checks are counted in `social_rate_events` with hourly and daily caps. Declines stick for 30 days and look like a pending request to the requester. `report_user` answers the same for unknown names. Terms can only be accepted through `accept_terms` at the current version. On iOS 26+ only Declared Age Range unlocks Social (a decline offers a retry); elsewhere a birth year is asked and mapped to a band on device. Account gains an analytics opt-out, policy links and a contact row.
- **Alternatives:** Rolling 24 h delay (leaks capture time to a polling follower); self-declared yes/no fallback (a minor can tap yes).
- **Why:** Fixes 1, 2, 3, 5 and the in-app part of 6 from `docs/security/social-threat-model.md`, which must ship before submission.
- **Reversibility:** Easy. Functions and screens only, plus one rate-event table and a `declined_at` column.

## 2026-12-14 Capture hardening from the security review (C8)
- **Decision:** (1) The offline queue moves from `Paths.document` to `Paths.cache`, which iOS leaves out of iCloud and computer backups and Android leaves out of Auto Backup. This supersedes the cache-directory rejection in the offline queue entry above. (2) Sign-out now clears the queue and the cached profile, like account deletion; the Account screen warns first when captures are waiting. (3) The camera uses a GPS fix only if it is at most 30 s old at the shutter (`app/src/lib/capture/fix.ts`) and watches every update (`distanceInterval: 0`). The server caps a capture at pending (`stale_fix`) when `fix.at` is missing, more than 120 s before the shutter, or more than 10 s after it. (4) Google sign-in errors show fixed copy instead of text from the redirect. (5) The App Attest key id must be canonical padded base64, and a malformed certificate is a 400. (6) The CI database grants new objects to `anon` and `authenticated` like hosted Supabase, and `supabase/tests/grants_test.sql` pins which security definer functions each client role can call.
- **Alternatives:** Encrypting queue files with a per-install key in SecureStore (keeps them in backups but unreadable; needs an AES library in JS); a native module to set the do-not-back-up flag on the document folder (another native build and untested Swift); keeping queued items after sign-out (the next person on the phone would carry the previous user's precise fixes for up to 24 h); trusting `getLastKnownPositionAsync()` with no age limit (a recent visit could vouch for a photo taken somewhere else).
- **Why:** Salar approved keeping an offline capture's precise fix on the phone for up to 24 h; a backup would have kept it as long as the backup exists. The cache folder costs one rare case: if the phone is nearly full the system may clear it and a waiting capture is lost. The 30 s fix rule closes the stale-fix gap that App Attest cannot see (the genuine app would have signed an old fix). iOS simulated-location detection was already in place: expo-location 58 sets `mocked` from `CLLocation.sourceInformation.isSimulatedBySoftware`, and the server hard-fails `mock_location`.
- **Reversibility:** Easy. Each is one module or one scoring cap; the 120 s server window is tuned in the field test.


## 2026-12-14 Moderation: suspension flag, in-app inbox, Resend email alerts (decided by Salar)
- **Decision:** `profiles.suspended_at` (written only by `mod_act`) turns off Social through `social_eligible` and stops shared exhibit links. Moderators are rows in a closed `moderators` table, added by hand in the SQL editor. `mod_reports` and `mod_act` (dismiss, take down, suspend, lift suspension) are the only way in, and every action writes `moderation_actions` with the moderator's username. Take-downs go in `moderation_removals`, so an owner cannot undo one through their own columns. New reports trigger the `report-alert` Edge Function from the app; it claims unalerted reports (`claim_report_alerts`, service role only), sends one email through Resend, and releases the claim if the send fails.
- **Alternatives:** Deleting the auth user as the only ban (loses the audit trail and the person's captures); a scheduled GitHub Action every 15 minutes (about 3,000 runner minutes a month on a private repo, over the free 2,000); Supabase database webhooks or pg_cron with pg_net (dashboard-only setup, not testable in CI); Slack or push alerts (Salar chose email).
- **Why:** Fix 4 (T6) of `docs/security/social-threat-model.md`: App Review guideline 1.2 needs a way to act on reports and remove users, and the terms promise review within a day. Triggering from the app means no polling cost and alerts within seconds; any signed-in caller can only flush the queue, never choose what is sent.
- **Reversibility:** Easy. Functions, two small tables and two profile columns; Resend is one fetch call and can be swapped for any email API.

## 2026-12-14 Theatrum rooms, quick view, capture viewer (Salar's test-build notes)
- **Decision:** Exhibits get a `theme` column from a fixed list of five rooms (Logbook, Dark gallery, Old masters, Modern show, Small NYC gallery), chosen at creation or later. Tapping an exhibit opens a full-screen room: a title wall, then one work per wall with a wall label (title, maker, venue, image license, the owner's note). New exhibits are made in one screen: title, description, room, and which captured works to hang. Explore list rows and the works under a map pin open a quick-view sheet; captures on Home and Profile open a swipeable viewer. Form screens lift fields above the keyboard (`automaticallyAdjustKeyboardInsets`).
- **Alternatives:** Free-form colors or user backgrounds (a shared page could carry anything; harder to keep the art the hero); rooms modeled on named museums (implies an endorsement we do not have); a separate themes table (overkill for five presets).
- **Why:** Salar asked for themed rooms around the works. Rooms only frame the art: the image is never tinted or cropped and the credit stays on the label (design rule 1). "Old masters" is used instead of "Renaissance" because most works in such rooms are later, and the label should not mislabel a period.
- **Reversibility:** Easy. One text column with a check; adding a room is a code change plus a migration to widen the check.

## 2026-12-14 Fixes from the first device test: photo upload, certificate checks, note sheet
- **Decision:** (1) The capture upload attaches the photo as an expo-file-system `File`. Since SDK 58 the global `fetch` is `expo/fetch`, which throws on React Native's `{ uri, name, type }` descriptors; the app read that as no connection and queued every capture. (2) App Attest certificate signatures are verified with `@noble/curves` 1.9.7 (`nist` entry, pinned in `supabase/functions/deno.json` and `deno.lock`) instead of `crypto.subtle.verify`. The Supabase Edge Runtime only pairs ECDSA P-256 with SHA-256 and P-384 with SHA-384, and Apple's P-384 intermediate signs the leaf with SHA-256, so every registration failed with NotSupportedError. Digests and the device's P-256 assertion stay on WebCrypto. A test now emulates the runtime's limits. (3) The field note sheet opens 1.6 s after a stamp, sits above the keyboard (KeyboardAvoidingView) and scrolls on short phones.
- **Alternatives:** `EXPO_PUBLIC_USE_RN_FETCH=1` to bring back React Native's fetch app-wide (hides the problem for every other request); a hand-written P-384 verifier (more code to audit than an audited library); `@peculiar/x509` (rejected earlier for its dependency tree).
- **Why:** Found on Salar's iPhone on 2026-12-14: no capture had reached the server and no attest key was stored. noble-curves is audited, has no dependencies, and is pinned to one version. This supersedes the "every signature through WebCrypto" part of the App Attest entry.
- **Reversibility:** Easy. One import and one function on the server; one line in the app client.


## 2026-12-14 Unverified captures in the logbook; App Attest key reset; embedder warm-up
- **Decision:** (1) Profile lists captures that are not verified in their own "Not verified" section: waiting to upload (still on the phone), pending ("Not verified yet", the owner's own photo through a one-hour signed link), and rejected only as `unrecognized` ("Not recognized", last 30 days). They earn no points and stay out of the capture count, streak, venues and Your eye. Captures rejected for anything else (simulated location, reused photo, no-photo venue, work elsewhere, hourly cap) are never listed. (2) The app's App Attest state moves to a new SecureStore name (`fuit.attest.v2.<user>`), and a key is dropped after any registration attempt that did not land, because Apple attests a key only once. (3) `capture-session` sends a health check to the embedder when the camera opens, and `verify-capture` waits up to 20 s for an embedding instead of 6 s.
- **Alternatives:** Showing every rejected capture (turns failed anti-spoofing checks into logbook entries); keeping unrecognized photos so the list has pictures (a data model and privacy change, put to Salar with the unknown-works question); keeping one embedder container warm (about $95 a month on Modal CPU; Salar chose scale to zero); a scheduled warm-up ping (keeps it awake all day for nothing).
- **Why:** Salar's 2026-12-14 test: captures uploaded but nothing appeared on his profile because only verified ones were shown. The same test showed no attest key registered: the first build's failed registration left a spent key with a one-hour retry, so the phone stayed unattested. The first capture after the embedder slept came back pending (`embedder_unavailable`), since a cold start takes longer than 6 s.
- **Reversibility:** Easy. One query and one section in the app; one storage key name; one fetch and one timeout on the server. The retry job for `embedder_unavailable` captures in the spec is still not built; those captures go to the review queue meanwhile.

## 2026-12-14 Works not in the catalog: keep a fingerprint, verify later (decided by Salar)
- **Decision:** A capture rejected only as `unrecognized` at a known venue keeps its image embedding (not the photo) in `capture_fingerprints` for up to a year. After each catalog embedding run, `late_match_fingerprints()` compares open fingerprints with public works at the same venue; a match at 0.8 similarity or more moves the capture to pending (`late_match`) and the review queue. `confirm_capture()` verifies a pending capture and awards points under the `record_capture` rules, dated the day of the visit. `unrecognized_venues()` gives curators counts per venue (3+ people in 90 days by default) as a cue to add works from open sources.
- **Alternatives:** Show only, never verify later (nothing stored, but lesser-known works never count); keep the photo too (lets the owner see it and curators identify the work, but stores photos of unknown places and bystanders, and needs a privacy policy change); crowd-added works on the map in v1 (risks mapping privately held works and copyrighted images, and needs curation tooling we do not have).
- **Why:** Salar wants captures of lesser-known works kept and later corroborated, ideally with artists or owners confirming. A fingerprint is enough to match later and far less sensitive than a photo. Matches go to a person before points because the late match has no live check of the capture. Group corroboration and artist claims with an ownership attestation (Kora, art-side rule 6) come after launch; crowd evidence never becomes a map pin by itself (art-side rules 1 and 2).
- **Reversibility:** Easy. One table and four service-role functions; dropping the table deletes every fingerprint.

## 2026-12-14 Points for the visit, not each work (decided by Salar)
- **Decision:** A place is a venue, or the work itself for an outdoor work with no venue. The first verified capture at a place on an NYC calendar day earns 20 points, the next four earn 5 each, then the place earns nothing more that day (at most 40). Captures past the limit still save and can go into exhibits. A return visit on another day scores again. The same work twice in one day earns once and does not use up a slot. Sensitive and needs_review works, flash, no-photo venues and pending captures still earn nothing. Rarity stops multiplying points and moves to collections. One function, `award_visit_points()`, serves both `record_capture` and `confirm_capture`. `record_capture` now also returns `place_scored`, which the result screen uses to say when today's points at a place are in.
- **Alternatives:** Keep per-work points with rarity (rewards photographing every wall label, the opposite of slow looking); per-work points with a daily cap (still pushes toward the cap at every visit); visit points only, with no capture bonus (gives no reason to look at a second work).
- **Why:** Salar flagged that per-work points turn a museum visit into shooting everything. Rewarding the visit matches what museums hope for (look slowly, pick what moves you) and what Fuit is for (go see real work). It also makes rapid-fire spoofing pay less: at most 40 points per place per day.
- **Reversibility:** Easy. One function and two constants; the ledger is append-only, so earlier rows stand and totals can be recomputed if the rules change again.
