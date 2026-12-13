# App structure: tabs, Home, and the v1 / v1.1 split

**Update 2026-12-13:** Salar decided Social ships at launch (Jan 14). v1 has five tabs. Section 7 and section 12 carry the extra work.

Status: proposed 2026-12-13. Owner: Salar. Reviewed by engineering-lead, design-lead, chief-curator, general-counsel.
Source: Salar's feedback after testing the first iPhone build (it opened to a plain map and a placeholder Profile tab).

Items marked **(founder decision)** need Salar's sign-off before they are built (`AGENTS.md` rule 3: data model for captures or users).

## 1. Goal and user story

Goal: the app opens to something worth looking at every day, and every tab maps to one job: today, find, capture and curate, friends, me.

User story: "When I open Fuit I see one artwork and a line of art history, and a reason to go see it today. I can scroll to see my streak, what is near me, and what people are capturing. I can find works and shows, capture one, say how the visit felt, build exhibits, and look back at my own record."

What Salar asked for, and where it lands:

| Salar asked for | Where it lives | When |
| --- | --- | --- |
| Home: daily brief (quote or fact plus a matching artwork), then profile summary, area happenings, what others capture | Home tab | v1 (anonymous totals plus a short strip of friends' activity) |
| Profile: captures, exhibits, streaks, taste profile, globe of capture places | Profile tab | v1 (city capture map); globe in v1.1 when there is more than one city |
| Tab for building exhibits and capturing | Capture tab (works in range, camera, Theatrum builder) | v1 |
| Beli-style review after capture: piece, showing, environment, feelings | Field note sheet after the stamp | v1, private by default |
| Per-piece capture stats and others' takeaways | Work detail | Counts in v1, plus friends' shared notes; public takeaways from strangers in v1.1 |
| Social tab: friends' and others' activity | Social tab | v1 (decided 2026-12-13), friends only at launch |
| Explore: exhibits, events, museums, showings nearby | Explore tab (map, list, On now) | v1 (On now behind the Jan 2 gate) |
| Artist mode | Mode switch on Profile (Kora), not a tab | Later (v1.2+) |

## 2. Tab bar

Native iOS tab bar (`expo-router/native-tabs`). Five tabs, the iOS maximum, all in v1.

| Order | Tab | Icon (single-weight line drawing) | v1 |
| --- | --- | --- | --- |
| 1 | Home | Sun on a horizon line | Yes |
| 2 | Explore | Compass rose | Yes |
| 3 | Capture | Stamp | Yes |
| 4 | Social | Two overlapping orbits | Yes (decided 2026-12-13) |
| 5 | Profile | Classical bust in profile | Yes |

Choices and why:

| Choice | Alternatives | Why |
| --- | --- | --- |
| Capture is a real tab that opens on "works in range" | Raised center camera button; camera only from work detail | `NativeTabs` (UITabBarController) has no raised button, and Apple HIG says tabs are places, not actions. Capture needs a target work inside a geofence, so a list in range is the useful first screen. Camera also opens from any work's detail page |
| Theatrum builder lives in the Capture tab; exhibits are viewed from Profile | Separate Exhibits tab | Exhibits are built from captures. Keeps the bar at five |
| The map moves to Explore | Map stays the first screen | Salar wants Home first; the map is a finding tool |
| Kora is a mode switch on Profile | Sixth tab; separate app | Keeps verified captures and artists' own work apart (art-side rule 6), and the bar at five |
| Plain tab names (Home, Explore, Capture, Social, Profile) | Named tabs (Today, Collect, Circle) | Clear on first launch. Internal names (Theatrum, Nulla Dies) appear inside screens, not on the bar. Can rename after design concepts |

## 3. Home

Top to bottom:

1. **Daily brief.** Nav title is the date ("Sunday 13 December"). Artwork full width, uncropped, nothing laid over it. Title, artist, date. A credit line under the image (artist, title, date, venue, image license). One quote or fact with a source line ("Vasari, *Lives*, 1550"). A link reading "Reported on view at The Met" (evidence wording, never a promise) opens the work's detail page with distance.
2. **Streak.** One line ("Week 3. One capture this week keeps it.") and seven small day marks. Points are not shown here.
3. **Near you.** Three rows: nearest uncaptured works, plus On now listings if that ships. "See all" opens Explore.
4. **From the community.** Anonymous totals with a floor of 10 ("41 captures near you this week, most at The Frick"), then up to three recent friend captures under Social rules (section 7) with "See all" to Social.
5. **Your recent captures.** Three thumbnails, linking to Profile.

Daily brief rules (chief-curator):

| Rule | Detail |
| --- | --- |
| Paired work | On view or outdoor in NYC, venue not opted out, open-access image with `image_license`, `sensitivity = 'none'`. Re-check display status the day before it runs |
| Quotes | Public domain, with a checkable primary source (letter, treatise, journal, interview) and page or URL. Good wells: Van Gogh letters, Vasari, Delacroix's Journal, Reynolds' Discourses |
| Banned misattributions | "Good artists copy, great artists steal" (Picasso), "Every child is an artist" (Picasso), "Art washes away from the soul..." (Picasso), "Simplicity is the ultimate sophistication" (Leonardo), "Art is never finished, only abandoned" (Leonardo), "I saw the angel in the marble" (Michelangelo), "Ancora imparo" (Michelangelo). Provenance-researcher confirms the list before launch |
| Facts | Cite a museum catalog, catalogue raisonné, or peer-reviewed source |
| Volume | 60 hand-checked briefs for launch (covers through mid-March). Drafted by provenance-researcher, signed off by chief-curator, sensitivity-reviewer checks pairings. No live AI generation |
| Tone | Curious and exact. One sentence of context. No unsourced superlatives |
| Delivery | One brief per city per day from a `daily_briefs` table; app caches the last brief and ships a bundled fallback |

Empty states:

| State | Behavior |
| --- | --- |
| New user, no captures | Brief shows. Streak: "Your first capture starts a streak." Near you offers "Use my location" (location primer appears only on tap) or a neighborhood picker |
| Location denied | Near you uses the chosen neighborhood; no distances |
| Outside NYC | Brief shows with "On view at The Met, New York" and no distance. Near you: "Fuit is mapping New York first" with "Browse New York" |
| Offline | Cached brief; sections show last known data with a quiet "Offline" note |

## 4. Explore

Map / List switch at top, plus a separate "On now only" toggle (it filters, it does not switch view).
- Map: today's map (works with `display_status in ('on_view','outdoor')`, venues not opted out), filters, venue sheet grouped by gallery.
- List: same results by distance, with kind filter and captured / not captured.
- On now only: shows events from `docs/specs/events-feed.md` on the map or list, only if the Jan 2 gate passes; otherwise the toggle is hidden.
- Venues: a venue page lists its works on view, photo policy, and On now items.

## 5. Capture

1. Capture tab opens on **Works in range** (works whose geofence contains the coarse fix) and an "Open camera" button. Out of range: nearest three works with distance and a link to Explore.
2. Camera, verifying, stamp, as in PRD 6.2.
3. **Field note** sheet slides up after the stamp. About 10 seconds; Skip is always visible:
   - Reaction to the visit, one tap: Moved me / Glad I saw it / Not for me **(decided 2026-12-13)**
   - Up to 3 feeling words from a fixed list of 12 (awed, calm, curious, unsettled, joyful, moved, puzzled, inspired, nostalgic, overwhelmed, peaceful, surprised). Stored as structured values (they feed work stats and Your eye) but shown as quiet text suggestions under the note field, not a grid of pills
   - How it was shown, optional: Quiet / Busy, Well lit / Hard to see
   - Optional text, 280 characters
   - Private by default. Notes never affect points
4. Below the tab's top section: **Your exhibits** list and "New exhibit" (Theatrum editor, PRD 6.6).

Why a visit reaction instead of stars on the artwork (chief-curator, engineering agrees): a 1 to 5 score on a Rembrandt treats the art as the product being judged and turns rarity and points into a fame contest. Rating the visit (how it was shown, the room, how it felt) keeps Beli's loop and keeps the art out of a leaderboard.

Sensitive works (human remains, sacred, contested, `needs_review`): no reaction or feeling words. Optional prompt "What did you learn about its context?", private only.

## 6. Work detail additions

- Capture count: "Captured 128 times by 94 people" (verified captures only). Phrase as evidence: "Reported on view, last seen 3 days ago". Never "verified work" or "authentic"; the stamp verifies the capture, not the art.
- At 10 or more notes: share of each reaction and top three feeling words. Below 10: nothing.
- No rankings or "most popular" lists anywhere.
- Friends' notes they chose to share appear under "From friends". Strangers' written takeaways: v1.1, moderated. Claims about authenticity, ownership or loans go to the provenance review queue and are never shown as fact.
- Sensitive works show context, no stats.

## 7. Social (v1, decided 2026-12-13)

What ships: a Social tab with an activity feed of people you follow (captures, new exhibits shared to friends, streak milestones), other users' profiles, follow requests, follower and following lists, find friends by username, and a share toggle on each field note ("Share with friends"). Strangers' activity and public takeaways on works stay in v1.1.

Safe defaults (general-counsel, chief-curator) **(founder decision: approve as a set)**:
- Friends only: a follow needs approval (private account by default), so only approved followers see activity. Sharing is on per capture with a "hide from activity" switch; notes share only when toggled.
- Venue and day only. Never the time, never a point, never outdoor-work coordinates tied to a person.
- Posted at least 24 hours after the capture. No "people near you now".
- Sensitive works and free-text notes that are not linked to a catalog work never appear.
- No social for users under 18 at first; age gate via Apple's Declared Age Range API **(founder decision: minimum age)**. Under-18s get the solo game with the Social tab showing an explainer.
- Username is the only identity shown. No real names, contacts upload, or phone-number matching at launch.
- App Store 1.2 tooling before launch: text filter on usernames, notes, exhibit titles; report on every item and profile; block (hides both ways, removes follow); moderation queue with removal within 24 h; in-app terms acceptance before first post; published contact at fuit.app and in Settings; DMCA agent registered.
- Age rating: answer yes to user-generated content and social; expect 13+ or 16+ on Apple's current scale.
- Moderator at launch **(founder decision)**: recommended Salar plus one backup, with an email alert on each report and a simple admin view.
- Before ship: privacy policy and terms updated for social, attorney review recommended (founder decision on spend), and security-trust-lead plus platform-policy-reviewer sign-off in the ship review.

## 8. Profile

- Header: username, "fuit hic since Jan 2027", streak in weeks, points in small type, gear to Settings.
- Capture map: marks snapped to venues, never precise points, visible only to the owner. v1 is a city map; the globe arrives in v1.1 with more cities.
- **Your eye** (taste profile): built from period, kind, medium, movement and venue of verified captures plus field-note reactions. Appears after 5 captures. Fixed templates, no LLM, terse second person: "You keep returning to the 17th century. Mostly Dutch light, mostly quiet rooms." Each line shows "Based on 12 captures". Describes objects, never peoples ("Achaemenid relief sculpture", not "exotic"). Never implies dwell time or anything else we do not measure ("you stay a long time" is out). Sensitive works excluded. Private.
- Collections progress, exhibits (view and share), all captures.
- Artist mode (Kora, later): "Switch to artist profile" opens a separate face with the user's own works, ownership attestation per upload, AI-generated label, image moderation, DMCA handling. Never mixed with captures.

## 9. Screen list

v1 (Jan 14):

| Area | Screens |
| --- | --- |
| Start | Onboarding (3 cards), location primer, camera primer, sign in |
| Home | Home |
| Explore | Map, list, venue page, filters, On now list and event detail (if go on Jan 2) |
| Works | Work detail, sensitive-work context |
| Capture | Works in range, camera, verifying, stamp, field note, rejected, pending, offline queue |
| Theatrum | Exhibit list, editor, add works, exhibit view |
| Profile | Profile, capture map, Your eye, collections, all captures |
| Settings | Settings, privacy, analytics opt-out, delete account |

Social (v1): Social feed, other user's profile, follow requests, follower and following lists, find by username, report sheet, block confirmation, terms acceptance, age gate explainer.

v1.1 (Feb 11): strangers' activity and public takeaways on work detail, capture globe, notification primer, event submission.

Later (v1.2+): artist profile (Kora), artist work upload with attestation.

## 10. Data model changes

| Change | Key columns | Approval |
| --- | --- | --- |
| `daily_briefs` | `publish_on` date unique per city, `city`, `kind` (quote, fact), `body`, `attribution`, `source_citation`, `source_url`, `work_id` FK, `status` | Catalog content, no founder approval needed |
| `capture_notes` | `capture_id` PK/FK, `user_id`, `reaction` (moved, glad, not_for_me), `feelings text[]` (max 3, fixed list), `shown` flags, `body` (max 280), `visibility` default `private`, `created_at` | **Approved 2026-12-13** |
| `work_stats(work_id)` RPC | Verified capture count, distinct capturers, reaction shares only when 10+ notes; no names or timestamps beyond "last seen" day | **Founder decision** (publishes aggregates of user activity) |
| `my_taste()` RPC | Computed from own captures joined to works | None (reads own rows) |
| v1: `follows` (`follower_id`, `followee_id`, `status` requested/accepted), `blocks`, `content_reports` (`reporter_id`, `target_kind`, `target_id`, `reason`, `status`), `moderation_actions`; `profiles` gains `visibility` (default private), `bio`, `terms_accepted_at`, `age_band`; `capture_notes.visibility` gains `friends`; `activity` view built from shared captures at least 24 h old, venue and day only | | **Founder decision** (users data model) |
| Later: `artist_works` | `owner_id`, `image_path`, `attest_owned`, `ai_generated`, `status` | **Founder decision** at Kora |

Deletion: `delete_account` also removes `capture_notes`.
Analytics: `field_note_saved` (reaction, feeling count, has_text; no text), `brief_opened`, `brief_see_it_tapped`. No location properties.

## 11. Edge cases

| Case | Behavior |
| --- | --- |
| No brief for today (content gap) | Show the most recent brief whose work is still on view |
| Brief's work went off view | Swap to the backup pairing for that day; flag for curator |
| Capture tab with location denied | Explain, link to Settings; Explore still works |
| Field note written offline | Saved with the queued capture; discarded if the capture is rejected |
| Capture rejected | No field note sheet |
| User deletes a capture | Its note is deleted; stats recompute |
| Fewer than 10 community captures this week | Community section hides |

## 12. Agent tasks (v1)

| # | Owner | Task | Files | Depends on | Parallel |
| --- | --- | --- | --- | --- | --- |
| T1 | mobile-engineer | Four-tab scaffold (Home, Explore, Capture, Profile), map moved to Explore, SF Symbols, route render tests | `app/src/components/app-tabs.tsx`, `app/src/app/{index,explore,capture,profile}.tsx` | None | Goes first |
| T2 | backend-engineer | `daily_briefs` migration, RLS (read published rows whose work is public), pgTAP tests | `supabase/migrations/`, `supabase/tests/` | None | Yes |
| T3 | provenance-researcher, chief-curator, sensitivity-reviewer | 60 briefs with citations and NYC pairings, plus 10 backups | `seed/data/daily-briefs.json` | T2 schema | Yes |
| T4 | mobile-engineer | Home: brief card with cache and fallback, sections, empty states | `app/src/app/index.tsx`, `app/src/components/home/*` | T1, T2 | After T1 |
| T5 | mobile-engineer | Explore: Map / List switch, venue page; On now slot | `app/src/app/explore.tsx` | T1 | With T4 |
| T6 | backend-engineer | `capture_notes` table, `work_stats` and `my_taste` RPCs, tests (10-note floor, sensitive exclusion, private by default) | migrations, tests | Captures migration; `work_stats` still needs founder approval | Yes |
| T7 | mobile-engineer | Field note sheet after stamp; stats on work detail | capture components | T6, capture flow (Dec 29) | After Dec 29 |
| T8 | mobile-engineer | Profile: capture map snapped to venues, Your eye templates | `app/src/app/profile.tsx` | T6 | After T6 |
| T9 | ux-designer, design-lead | Layouts and empty states for all tabs in the chosen visual direction | `docs/design/` | Visual concepts thread | Start now |
| T10 | security-trust-lead | Review T6 to T8 | | T6 to T8 | |

Social adds S1 to S9 below, about 14 more engineering days in parallel.

| # | Owner | Task | Depends on | Parallel |
| --- | --- | --- | --- | --- |
| S1 | backend-engineer | `follows`, `blocks`, profile visibility migration, RLS so blocked users see nothing, pgTAP tests | Founder approval | Yes |
| S2 | backend-engineer | `activity` RPC: accepted followers only, 24 h delay, venue and day only, sensitive works excluded, blocks honored; tests for each rule | S1, captures migration | After S1 |
| S3 | backend-engineer | `content_reports`, `moderation_actions`, text filter Edge Function (word list plus model check) on usernames, notes, exhibit titles | S1 | Yes |
| S4 | mobile-engineer | Social tab: feed, empty state ("Find friends by username"), profile view, follow requests | T1, S2 | After S2 |
| S5 | mobile-engineer | Report and block sheets on every item and profile; terms acceptance before first share | S3 | Yes |
| S6 | mobile-engineer | Age gate (Declared Age Range), under-18 explainer | T1 | Yes |
| S7 | backend-engineer | Admin moderation view and report email alert | S3 | Yes |
| S8 | copywriter, general-counsel | Community guidelines, terms and privacy policy updates for social | None | Start now |
| S9 | security-trust-lead, platform-policy-reviewer | Threat model for stalking and scraping; 1.2 and age-rating review | S2 to S6 | Before Jan 5 |

Schedule: the base layout is about 12 engineering days, run beside capture work and never taking its agents or review slots. If capture slips on Dec 29, cut in this order: Home community section, Your eye, friends' shared notes (activity shows captures only), field note. Social safety tasks (S1 to S3, S5, S6, S9) are never cut while the Social tab ships; if they are not done by Jan 3, the Social tab is hidden behind its remote flag and ships in v1.1. Theatrum keeps its Jan 2 cut line.

## 13. Acceptance criteria

1. App opens to Home; tab bar shows Home, Explore, Capture, Social, Profile in that order.
2. Home shows a brief whose work is on view or outdoor, licensed, and not sensitive; test fails if any of those is false.
3. The "Reported on view at ..." link opens work detail for that work, and the brief shows a credit line with the image license.
4. Capture tab lists only works whose geofence contains the user's coarse fix.
5. Field note can be skipped in one tap; saving it never changes points (test on `points_ledger`).
6. A note is private unless a later release adds sharing; no client can read another user's note (RLS test).
7. Work stats show nothing for sensitive works and no reaction shares below 10 notes.
8. Capture map plots venue points only; no query returns `capture_location`.
9. Your eye hides below 5 captures and excludes sensitive works.
10. Community totals hide below 10.

## 14. Changes from the visual concepts review (2026-12-13)

Folded in from `docs/design/visual-concepts.md`: On now is a toggle, not a third view; the brief link uses evidence wording with a credit line; feeling words are shown as text suggestions, not pills (kept as structured data because Salar approved them on Dec 13 and stats and Your eye need them); Your eye never claims dwell time. Rarity already makes much-captured works (for example *The Starry Night*) score low (PRD 6.5).
11. Activity is visible only to accepted followers, never earlier than 24 h after capture, and shows venue and day, never time or a point (RLS and RPC tests).
12. A blocked user cannot see the blocker's profile, activity, or notes, and the follow is removed.
13. Every feed item, note, and profile has Report; a report reaches the moderation view and alerts the moderator.
14. Users under the minimum age cannot follow, be followed, or share.
15. The Social tab can be hidden by a remote flag without an app update.
