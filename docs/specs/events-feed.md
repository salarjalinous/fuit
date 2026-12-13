# Spec: local art events feed ("On now")

Status: approved 2026-12-13. Scope: slim v1, gated on Jan 2. Data model (section 5) approved by Salar as written. Owner: Salar. Related: `docs/PRD.md` (product), `docs/decisions.md` (2026-12-13 entry "Events feed: slim v1 gated on Jan 2").

Working name in the app: **On now**. Internal name suggestion: **Hic et nunc** ("here and now"), the present-tense partner to "fuit hic". Both are placeholders for Salar.

## 1. Recommendation first

**Decision (Salar, 2026-12-13): option B, a slim read-only v1, shipped only if capture and Theatrum are on track at the Jan 2 go/no-go.** If it is a no-go, the slim feed stays behind a flag and ships in v1.1 (target Feb 11, 2027) with no rework. The slim tasks run in parallel from Dec 14 and must never take an agent or review slot from capture work.

Claude recommended option C. The options as presented:

| Option | What ships Jan 14 | Cost to the launch | Verdict |
| --- | --- | --- | --- |
| A. Full feature in v1 | Nightly web search, flyers, user submissions | UGC moderation tooling, DMCA process, App Review guideline 1.2 surface, a second ingestion system, all before Jan 5 freeze | No. Puts capture (the reason the app exists) at risk |
| **B. Slim v1 (chosen)** | Read-only NYC list from about 25 curated venue feeds plus NYC Parks data, no flyers, no submissions | About 8 agent tasks, plus Salar reviewing the venue list and copy in the week of Dec 29 | Chosen. Gate: capture on TestFlight by Dec 29 **and** Theatrum a go on Jan 2 |
| C. v1.1 (Claude's recommendation) | Nothing user-visible | Zero on the critical path. Pipeline built Jan 6 to Jan 27, app UI and review Jan 27 to Feb 10 | Fallback if B is a no-go on Jan 2 |

Why C was recommended: the feed is a strong retention hook for the Wanderer persona, but it is a second product (a listings service) with its own failure modes: stale or wrong times, image rights, and moderation. None of it helps a user complete a verified capture, which is goal 1 in the PRD. Shipping it wrong (a cancelled show listed as on, a flyer we had no right to use) costs more trust than shipping it a month later.

**Engineering vs art tension, flagged.** Engineering wants the cheapest path: web search, scrape the venue page, grab the og:image flyer, show it. The art side says no: flyers and press images are copyrighted, venue text is copyrighted, and a wrong listing sends people to a closed gallery. Resolution in this spec: facts (title, dates, venue, artists, curators) are free to state and link; images and prose need a license or our own words; every listing shows its source and when we last checked it.

## 2. Goal and user stories

**Goal.** Show what is on view or happening in the arts near the user or in their city this week, so they have a reason to go out today, and connect each listing to works they can capture.

| As a... | I want to... | So that... |
| --- | --- | --- |
| Wanderer | open "On now" and see exhibitions, openings, and art events within a short trip | I can pick something to do tonight |
| Collector | see which listings are at venues with capturable works, and which featured works are in the catalog | I can plan a capture outing |
| Art lover | see the artists and curators, dates, and a link to the venue's own page | I can decide if it is worth going and read more at the source |
| Any user | pull to refresh | I see the latest the app knows, including today's changes |
| Any user | submit an event I know about (v1.1 phase 2) | the feed covers small galleries and pop-ups the crawler misses |
| Any user | report a listing as wrong, cancelled, or inappropriate | bad data gets fixed fast |
| Venue | opt out, or correct a listing | we control how we appear |

Out of scope: ticket sales, RSVPs, social sharing, push notifications for events, cities other than NYC (the model is city-agnostic), private events, events with no fixed public venue.

## 3. What a listing shows

| Field | Required | Source of truth | Notes |
| --- | --- | --- | --- |
| Title | Yes | Source record | Fact, may be shown verbatim |
| Kind | Yes | Classifier | exhibition, opening, talk, tour, performance, fair, festival, workshop, other |
| Dates and times | Yes | Source record | Exhibitions are a date range; events have start and end times. Shown in America/New_York |
| Venue name, address, distance | Yes | `venues` row | Distance from the coarse (110 m) location, rounded to 0.1 mi |
| Image | No | Licensed image only (section 6) | Falls back to a typographic card designed in the app, never a scraped flyer |
| Summary | No | Our own 1 to 2 sentence summary of facts in the source | Never venue prose copied verbatim |
| Artists, curators | No | Source record | Linked to Wikidata QIDs where matched; names only otherwise |
| Featured works | No | Catalog match | Only works already in the public catalog (RLS applies). Shown as "Featured, per the venue" |
| Price | No | Source record | "Free", "Pay what you wish", or text; never computed |
| Source link | Yes | `event_sources` | "Listed by [venue or source]. Checked [date]." Taps out to the source |
| Confidence | Yes, internal | Pipeline | Low-confidence listings are hidden, not shown with a warning |
| Context note | When sensitive | Curator | Same rule as works: human remains, sacred, contested items get context, never points |

The app never says an event "features the original" or anything about authenticity or ownership. Featured works are "listed by the venue".

## 4. Sources and their terms

Ranked by trust. The pipeline prefers the highest-ranked source for each fact and records every source it used.

| Rank | Source | How | Terms and risk | Use |
| --- | --- | --- | --- | --- |
| 1 | Venue's own structured data: iCal feeds, RSS, schema.org `Event` / `ExhibitionEvent` JSON-LD on the venue's pages | Per-venue adapter, fetched nightly | Publishing structured data is an invitation to index it. Still: honor robots.txt, identify our crawler, one request per page per night, store facts and a link only | Primary source for NYC. Start with about 25 venues: major museums, Parks, and a gallery cluster in Chelsea and the Lower East Side |
| 2 | NYC Open Data: NYC Parks Public Events, Upcoming 14 Days (`w3wp-dpdi`) and the NYC Parks Events Listing tables | Socrata API, nightly | NYC Open Data terms of use (open, attribution as source). Filter to art categories and art keywords | Outdoor and public-space art events |
| 3 | NYC Open Data: DCLA Cultural Organizations | Socrata, weekly | Open | Seeds the venue registry (addresses, names), not events |
| 4 | Ticketmaster Discovery API (Arts and Theatre) | API key, nightly, within rate limit | Allows caching only "for reasonable periods", must remove content within 24 h on request, must not replicate Ticketmaster's experience, revenue limits unclear. Images are Ticketmaster's, not to be used as a generic image host | Optional. Performance-adjacent art events. Founder decision (lock-in is low, but commercial terms need a read before monetization) |
| 5 | Discovery via web search (Claude API web search tool) | Nightly batch of targeted queries ("new exhibitions Chelsea galleries this week") | $10 per 1,000 searches plus tokens. A search result is a lead, not a source | Finds venues and pages we do not cover yet. Every lead must be confirmed on the venue's own page before it can publish, and new venues go to the review queue |
| 6 | User submissions (phase 2) | In-app form | We are the host: needs moderation, reporting, DMCA agent | Small galleries, pop-ups, student shows |

Ruled out:

| Source | Why not |
| --- | --- |
| Eventbrite | Public event search API was shut down in December 2019; only an organizer's own events are available. Scraping eventbrite.com violates its terms |
| Artsy public API | Being retired; Artsy says it "may be taken down at any time". The partner API is a business conversation for later |
| Instagram, Facebook events, Resident Advisor, Time Out, aggregator sites | Terms prohibit scraping; their editorial text and images are theirs |
| Google Places photos for venue images | Paid, caching restricted, and lock-in. Use Wikimedia Commons instead |
| Raw scraping of HTML without structured data | Brittle and legally weaker. Allowed only for a venue we have reviewed and listed in the registry, through the LLM extractor, storing facts only |

Cost estimate for NYC (Claude Haiku 5.5 for extraction at batch prices, Claude web search for discovery): about 50 searches and 300 page extractions per night is roughly $0.50 for search plus under $0.50 for tokens, so **about $30 per month**. Ticketmaster and NYC Open Data are free. Prices checked 2026-12-13 on Anthropic's pricing page; re-check before enabling.

## 5. Data model (approved by Salar 2026-12-13)

New migration `supabase/migrations/<ts>_events.sql`. Reuses `venues`; adds a `gallery` and `other_cultural` value to `venue_kind` and a nullable `website` and `city` column.

| Table | Key columns | Client access |
| --- | --- | --- |
| `events` | `id`, `venue_id` (required, FK), `title`, `kind` (enum), `starts_on`, `ends_on`, `starts_at`, `ends_at`, `all_day`, `timezone` (default America/New_York), `summary` (ours), `price_text`, `url` (canonical, venue's page), `image_url`, `image_license`, `image_credit`, `image_source`, `status` (enum: `draft`, `published`, `needs_review`, `rejected`, `cancelled`, `expired`), `confidence` (0 to 1), `sensitivity` (reuses enum, default `none` for events, `needs_review` if the classifier flags), `last_verified_at`, `dedupe_key`, `created_at`, `updated_at` | Read where `status = 'published'`, venue not opted out, `ends_on >= today` (RLS) |
| `event_people` | `event_id`, `name`, `role` (`artist`, `curator`, `performer`, `speaker`), `wikidata_qid` | Read via parent event |
| `event_works` | `event_id`, `work_id` | Read; works still filtered by works RLS |
| `event_sources` | `id`, `event_id`, `source_kind` (`venue_feed`, `json_ld`, `open_data`, `ticketmaster`, `web_search`, `user`), `source_url`, `fetched_at`, `content_hash`, `raw` jsonb | `source_kind`, `source_url`, `fetched_at` readable; `raw` hidden by column grant |
| `event_source_registry` | `id`, `venue_id`, `kind` (`ics`, `rss`, `json_ld`, `api`, `llm_page`), `url`, `enabled`, `robots_ok`, `last_run_at`, `last_status`, `failure_count` | None (service role) |
| `event_submissions` (phase 2) | `id`, `user_id`, `payload` jsonb, `image_path`, `attest_accurate`, `attest_image_rights`, `status`, `reviewer_note`, `created_at` | Own rows read and insert via RPC; rate limited |
| `event_reports` | `id`, `event_id`, `user_id`, `reason` (`wrong_time`, `cancelled`, `wrong_place`, `inappropriate`, `rights`), `note`, `created_at` | Insert own; no read |
| `ingest_runs` | `id`, `started_at`, `finished_at`, `source_counts` jsonb, `errors` jsonb | None |

Constraints and rules in the database:

1. `image_requires_license` check, same as `works`.
2. `venue_id` is required: no listing without a public venue. The venue must have a public street address or be a park. Private residences are never venues (art-side rule 1: no publishing where private collections sit). Pipeline rejects addresses that resolve to residential buildings unless the venue is in the reviewed registry.
3. `status = 'published'` requires `confidence >= 0.7` and at least one source of rank 1, 2, 4, or a moderator approval.
4. Nightly `expire_events()` sets `status = 'expired'` where `ends_on < today`.
5. User location is never stored for this feature.

## 6. Images and text rights

| Image type | Allowed? | Rule |
| --- | --- | --- |
| Flyer or poster from the web (og:image, Instagram, venue page) | **No by default** | Copyrighted graphic design, usually showing copyrighted artwork. Hotlinking does not avoid liability in New York federal courts (the "server test" was rejected in SDNY, *Goldman v. Breitbart*, 2018). Fair use for promotion is arguable, not reliable |
| Venue-provided image (venue sends it or marks it for press use with publicity terms) | Yes | Record `image_source = 'venue_press'`, credit line, and the terms URL. Respect any end date in the terms |
| API-provided image under the API's display terms (Ticketmaster) | Yes, within terms | Shown only with that listing, removed with it, never reused elsewhere |
| Venue building photo from Wikimedia Commons | Yes | CC0, CC BY, or CC BY-SA, with attribution shown. Public-domain and CC0 preferred. Building exteriors in the US are fine to photograph (architectural works exemption, 17 U.S.C. 120(a)) |
| Catalog image of a featured work | Yes | Only the already-licensed open-access image from `works` |
| User upload (phase 2) | Yes, with attestation | User attests they made it or the organizer authorized promotion. Shown after moderation. DMCA takedown path required (below) |
| No licensed image | Fallback | Typographic card: title, dates, venue, in the app's type system. This is the default, so design it well |

Text: titles, dates, names, and prices are facts. Venue descriptions are copyrighted prose: we store a short summary in our own words generated from the facts, with a link to the full text at the source. The summarizer prompt forbids adding claims not in the source and must keep artist and curator attributions exactly as the venue states them.

Before user uploads ship: register a DMCA designated agent with the US Copyright Office (small fee, renewed every 3 years) and publish a takedown address at fuit.app. This is required for the section 512(c) safe harbor and is cheap insurance for Theatrum too.

## 7. Moderation of user submissions (phase 2)

1. Submissions require sign-in, an account at least 7 days old with one verified capture, and a limit of 3 pending submissions per user.
2. Required: title, venue (pick from registry or propose a new public venue), dates, a link to a public page for the event. A link to the venue's or organizer's own page raises confidence; a social-only link stays low.
3. The pipeline cross-checks the link (same extractor as rank 1) and auto-flags mismatched dates or venues.
4. Every submission lands in a review queue; nothing auto-publishes in phase 2. Reviewers: Salar and invited trusted moderators (Salar named his brother and friends as testers; moderator access is a separate role flag).
5. Rejected categories: private residences and invite-only events, events with no public address, commercial sales events with no exhibition, events at venues that opted out, anything that breaks the community guidelines.
6. Reports: 2 independent `cancelled` or `wrong_time` reports hide a listing pending review; 1 `rights` report hides the image immediately.
7. App Store guideline 1.2 (user-generated content) needs filtering, reporting, blocking abusive users, and published contact info. The report button covers listings; block applies to the submitting account.

## 8. Accuracy and staleness

| Risk | Rule |
| --- | --- |
| Event cancelled or changed after we fetched it | Re-fetch every published listing's source nightly. If the source page disappears or the event vanishes from the venue feed, set `needs_review` and hide it |
| Stale listing | Hide listings whose `last_verified_at` is older than 72 hours for one-off events or 7 days for exhibitions |
| Wrong time zone or recurring hours | Store dates in the venue's time zone. Exhibitions show a date range and link to the venue for hours; we do not claim opening hours unless the source states them |
| Duplicates across sources | `dedupe_key = venue_id + normalized title + start date`; merge sources into one event, keep the highest-rank facts |
| LLM extraction errors | Extractor returns JSON with a per-field quote from the page; a field without a supporting quote is dropped. Confidence below 0.7 goes to review |
| Venue changes its site | Adapter `failure_count`; after 3 failures, disable and alert |
| Holiday closures | Out of scope; link to the venue |

Every listing shows "Checked [date]" so users can judge freshness themselves.

## 9. Architecture

| Part | Choice | Notes |
| --- | --- | --- |
| Schedule | Supabase Cron (`pg_cron`) at 03:00 America/New_York (08:00 UTC; shift with DST or accept the hour drift) | Calls `net.http_post` to the orchestrator Edge Function with the project URL and secret key read from Vault, per Supabase's scheduling guide |
| Orchestrator | Edge Function `events-ingest-plan` | Reads `event_source_registry`, enqueues one job per source into a Supabase Queue (`pgmq`) |
| Workers | Edge Function `events-ingest-worker`, triggered by a second cron every minute until the queue drains | One source per invocation keeps each run well under the Edge Function wall-clock limit and isolates failures |
| Discovery | Edge Function `events-discover` (weekly to start, nightly later) | Claude web search with a capped query list; outputs leads to `review_queue`, never publishes |
| Extraction | Shared module: ics/rss/JSON-LD parsers first, Claude Haiku extractor only for `llm_page` sources | Prompt and JSON schema versioned in the repo; fixtures in tests |
| Feed API | RPC `events_near(lat, lng, radius_m, from_date, to_date, kinds[])` and `events_in_city(city, ...)` | SECURITY INVOKER so RLS applies. Same 3-decimal coarsening as the map. Radius capped at 25 km, 200 rows |
| Pull to refresh | Re-calls the RPC | **Does not trigger a live internet search.** Live search per user would cost money per pull, invite abuse, and be slow. The nightly run plus a midday re-check of today's events keeps it fresh |
| Secrets | Anthropic key and Ticketmaster key in Supabase Edge Function secrets; service key in Vault | Never in `EXPO_PUBLIC_*` |

Salar asked for "nightly, or when the user refreshes". This spec does nightly ingestion plus a 13:00 re-check of today's listings, and pull-to-refresh reads the latest results. If he wants refresh to search live, that is a founder decision with a cost and abuse tradeoff.

## 10. API contract

`events_near(lat double precision, lng double precision, radius_m double precision default 5000, from_date date default current_date, to_date date default current_date + 7, kinds event_kind[] default null)` returns rows of:

`id, title, kind, starts_on, ends_on, starts_at, ends_at, all_day, venue_id, venue_name, venue_kind, latitude, longitude, distance_m, summary, price_text, url, image_url, image_license, image_credit, people jsonb, featured_work_ids uuid[], sources jsonb (kind, url, fetched_at), last_verified_at, sensitivity`

Ordered by: happening today first, then distance, then start date. Exhibitions closing within 7 days get a "Closing soon" flag computed client-side.

`submit_event(payload jsonb)` (phase 2): validates, rate limits, inserts into `event_submissions`, returns `{ id, status }`.

`report_event(event_id uuid, reason event_report_reason, note text)`: inserts, applies hide rules, returns `{ ok }`.

## 11. Privacy

- Location: the feed uses the same 110 m coarsened coordinate as the map, or a chosen neighborhood when permission is denied. Nothing is stored. No change to the app's location permission (foreground only).
- Analytics (PostHog): `events_feed_opened`, `event_opened` (event_id, kind, venue_id), `event_source_tapped`, `event_reported`. No coordinates.
- Submissions are linked to the account and deleted with it.
- Outbound crawler identifies as `FuitBot` with a contact URL at fuit.app; no user data leaves in crawls.

## 12. Edge cases

| Case | Behavior |
| --- | --- |
| Location denied | City feed for NYC, sorted by date |
| User outside NYC | "On now covers New York for now" plus the NYC feed |
| No listings in radius | Expand to 25 km, then city |
| Event at a venue that opted out | Not shown (RLS) |
| Event with no licensed image | Typographic card |
| Exhibition includes human remains or sacred objects | Context note from the curator review list; feed still lists it; no points tie-in |
| Event at a private home or "address on RSVP" | Rejected by the pipeline and moderation |
| Venue bans photography | Listing shows the venue's photo policy, so users know captures are off there |
| Same event from venue feed and Ticketmaster | Merged; venue facts win |
| Source says sold out or cancelled | Status `cancelled`, shown struck through for 24 h, then hidden |
| Multi-venue festival | One listing per venue, grouped by festival name |
| Featured work in the listing is not in the catalog | Show the name as text; never create a catalog work from an event listing |

## 13. Acceptance criteria

1. With seeded fixtures, `events_near` returns only published, non-expired events at non-opted-out venues within the capped radius (SQL test).
2. An event with `image_url` and no `image_license` cannot be inserted (SQL test).
3. An event with no `venue_id` cannot be inserted (SQL test).
4. Anon and authenticated roles cannot read `event_sources.raw`, `event_submissions` of others, `event_reports`, or `event_source_registry` (SQL test).
5. The nightly run on recorded fixtures for 5 venues (ics, rss, JSON-LD, Parks Socrata, one LLM page) produces the expected events, merges a planted duplicate, and expires a past event (seed/edge unit tests with no network).
6. The LLM extractor drops any field without a supporting quote (unit test with a fixture response).
7. A listing whose source disappears is hidden by the next run (test).
8. The app feed screen renders with no image, a licensed image, a cancelled event, and an empty state, and never renders a listing missing a source link (component tests).
9. No PostHog event in this feature has a coordinate property (test on the event builder).
10. Pull to refresh makes exactly one RPC call and no other network request (test).
11. A curator has reviewed the initial venue registry and the sensitivity list before the feed is enabled.

## 14. Agent task breakdown

Parallel groups can run at the same time. Each task ships with tests and passes CI.

| # | Task | Owner agent | Inputs | Outputs and files | Depends on | Parallel group |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | Events schema, RLS, `events_near`, expire function | backend-engineer | This spec section 5, 10 | `supabase/migrations/*_events.sql`, `supabase/tests/events_test.sql` | None (data model approved 2026-12-13) | 1 |
| E2 | Venue and source registry for NYC (about 25 venues), with robots.txt and terms notes per source | provenance-researcher, reviewed by chief-curator | DCLA dataset, venue sites | `seed/events/registry.json`, review notes in PR | None | 1 |
| E3 | Parsers: iCal, RSS, JSON-LD Event, Parks Socrata, with recorded fixtures | backend-engineer | E2 sample URLs | `seed/src/events/parsers/*`, tests | None | 1 |
| E4 | LLM page extractor with quote-backed JSON schema | backend-engineer | Section 8 rules | `seed/src/events/extract.ts`, prompt file, fixture tests | None | 1 |
| E5 | Typographic event card and feed list design | ux-designer, design-lead | Section 3, design taste guideline | Figma-free spec in `docs/design/events-feed.md` | None | 1 |
| E6 | Ingest orchestrator and worker Edge Functions, queue, cron SQL | backend-engineer | E1, E3, E4 | `supabase/functions/events-*`, cron migration, tests | E1, E3, E4 | 2 |
| E7 | Dedupe, merge, staleness rules | backend-engineer | E1 | Shared module plus tests | E1 | 2 |
| E8 | App feed screen, pull to refresh, empty and error states | mobile-engineer | E1 RPC, E5 | `app/src/app/(tabs)/on-now.tsx`, components, tests | E1, E5 | 2 |
| E9 | Listing detail screen with sources, people, featured works | mobile-engineer | E8 | Components and tests | E8 | 3 |
| E10 | Report flow and hide rules | mobile-engineer, backend-engineer | E1 | RPC, UI, tests | E1, E8 | 3 |
| E11 | Rights and policy review: image rules, Ticketmaster terms, crawler policy, UGC requirements | ip-counsel, platform-policy-reviewer | This spec | Review notes in PR | None | 1 |
| E12 | Sensitivity pass on registry venues and first live run | sensitivity-reviewer | E2, first run output | Review list | E6 | 3 |
| E13 | Discovery via web search, leads to review queue | backend-engineer | E6 | `events-discover` function, tests | E6 | 3 (can slip) |
| E14 | Phase 2: submissions, moderation queue, DMCA page | backend-engineer, mobile-engineer, trust-safety-moderator | E1, DMCA agent registered | RPC, UI, policy | v1.1 shipped | Later |

**Slim v1 scope (option B):** E1, E2, E3, E5, E6 (no LLM sources), E7, E8, E9, E11, E12. Venue feeds and NYC Parks only, typographic cards plus Wikimedia Commons venue photos, no web search, no Ticketmaster, no submissions. Reporting is a "Report a problem" link that emails us (no UGC, so App Store guideline 1.2 does not apply). The tab ships behind a remote flag so it can be turned off without a build.

| Date | Slim v1 milestone |
| --- | --- |
| Dec 14 to 20 | E1, E2, E3, E5, E11 in parallel. Salar signs off on the events tables (E1) |
| Dec 21 to 27 | E6, E7, E8. First nightly run against staging |
| Dec 28 to Jan 1 | E9, E12. Curator and sensitivity review of live output; Salar reviews the venue list |
| Jan 2 | Go/no-go with Theatrum. Go: flag on in the submission build. No-go: flag off, ships in v1.1 |
| Jan 5 | Feature freeze and submission |

After launch (v1.1): E4 (LLM pages), E10 (in-app reports), E13 (web search discovery). Phase 2 (submissions, E14) after that.

## 15. Decisions needed from Salar

1. ~~v1 vs v1.1~~ Decided 2026-12-13: slim v1, gated on Jan 2.
2. ~~Approve the events data model (section 5).~~ Approved 2026-12-13.
3. Pull to refresh reads the nightly results (recommended) vs triggers a live search.
4. Spend about $30 per month on Claude web search and extraction for NYC.
5. Use Ticketmaster Discovery API (optional, recommended no for v1.1; venue feeds cover art better).
6. User submissions in phase 2 after v1.1, with moderators named; register a DMCA agent before they ship.
7. Feature name: "On now" in the UI; "Hic et nunc" internally, or another.
