# Social v1 threat model (spec task S9)

Owner: security-trust-lead, 2026-12-14. Scope: `supabase/migrations/20261214110000_social.sql`, `20261214100000_theatrum_and_briefs.sql`, `20261214010000_profiles.sql`, captures migrations, `app/src/lib/social/api.ts`, `app/src/app/(tabs)/social.tsx`, `app/src/app/friends/*.tsx`, `app/src/lib/age/declared-range.ts`.

Risk review, not legal advice. Confirm with a licensed attorney before relying on it.

## Assets and actors

Assets: where and when a user was (venue and `captured_on` in `friends_activity`, plus the moment an item first appears); the social graph; username existence and adult status (a proxy for "minor"); moderation integrity; shared exhibits at `fuit.app/e/<token>`.

| Actor | Goal | Means |
| --- | --- | --- |
| Known stalker (ex-partner, coworker) | Routine and timing | Often an approved follower, own JWT, curl |
| Scraper | Usernames and graphs | Many accounts, scripted RPCs |
| Harasser | Contact after decline or block | New accounts, requests, reports |
| Adult seeking minors | Find under-18 users | Enumeration oracles, exhibit links |
| Minor | Get into Social | Age screen, direct RPC |

## What already holds

All functions set `search_path = ''` and either reject a null `auth.uid()` or filter on it (null matches no rows). Social tables and helpers are closed to clients; the only anon entry points are `shared_exhibit` and `todays_brief`. `find_user` and `request_follow` return the same empty result or `no such user` for unknown, ineligible, blocked and self. Blocks are checked on every read; `block_user` and `end_follow` work without the gate. `age_band` has no column grant and the RPC only lowers it.

## Threats ranked (likelihood x impact)

| # | Threat | L x I | Mitigated by | Gap |
| --- | --- | --- | --- | --- |
| T1 | Timing leak: an item appears exactly 24 h after `captured_at`, so a follower who polls `friends_activity` (or opens the tab often) learns the capture time. Breaks "never the time". | H x H | Approval, day-only display | No fixed release boundary, no RPC rate limit |
| T2 | Minor reaches Social: on iOS 26 a minor declines Declared Age Range, `askApple` falls back to the yes/no question, and they tap "I am 18 or older". A null band can also be set to `18_plus` by direct RPC. | H x H | One-way band, server gate | Decline leads to self-declaration |
| T3 | Username and minor oracle: `username_available` (unlimited) proves a name exists; an empty `find_user` then means minor, non-social, or blocked you. `report_user` on an unknown name raises a not-null error before insert, so failed probes never count toward the 20/day cap. | H x M | Exact match only | No limits on these calls |
| T4 | Request harassment: a decline deletes the row, so the requester can ask again at once; withdrawing via `end_follow` resets the 50/day count. | M x H | Cap over live rows | No decline memory or request log |
| T5 | `friends_activity` returns `work_id`; for outdoor works the public catalog gives coordinates, breaking "never outdoor-work coordinates tied to a person". | M x H | Inner join drops venueless captures | Outdoor works with a venue still show |
| T6 | Moderation cannot act: `blocked_terms` is empty, no report alert or admin view (S7), and `moderation_actions` changes nothing because `social_eligible` checks no suspension. Terms promise 24 h removal. | H x H (App Review) | Report and block sheets | No enforcement |
| T7 | `terms_accepted_at` is client-writable (profiles grant), so `accept_terms` can be skipped and new versions are never re-accepted. | M x M | `accept_terms` RPC | Column grant |
| T8 | Gaps in report and block: none on the find result; shared exhibits cannot be reported (no exhibit id, anon cannot report); blocked users keep exhibit links; no contact in Settings. | M x M | Feed and connection rows | Listed |
| T9 | Username recycling: names change anytime and free up at once; username-keyed actions can hit the new holder. | M x M | Reserved names | No hold or cooldown |
| T10 | Pattern of life and co-location from venue plus day over weeks. | M x M | Hide switch, approval | Inherent; disclose |
| T11 | `shared_exhibit` shows a minor's username as curator. | L x M | 96-bit revocable token | Not age-aware |
| T12 | `text_is_allowed` builds a regex from `term` (metacharacters misbehave) and is executable by `authenticated` (list oracle). | L x L | Normalisation | Listed |

Note: `captured_on` uses the New York date, so a traveller's day can be off by one. That only blurs, so no fix needed.

## Fixes by priority

1. **T1, T5: new migration replacing `friends_activity`.** Swap `c.captured_at <= now() - interval '24 hours'` for `c.captured_on <= (now() at time zone 'America/New_York')::date - 2`, so release happens at New York midnight and says nothing about the hour. Use `w.display_status = 'on_view'` to drop outdoor works. Mirror in `isVisibleActivity` (`app/src/lib/social/activity.ts`). pgTAP tests for both.
2. **T2: `app/src/app/friends/age.tsx`, `app/src/lib/age/declared-range.ts`.** On iOS 26+, a decline or unsettled range sets no band and offers Retry; never show yes/no there. Elsewhere, use a neutral birth-year question mapped to a band on device (year never sent). Record direct-RPC self-declaration as residual risk.
3. **T3, T4: `20261214110000_social.sql` plus profiles.** Add closed `social_rate_events(user_id, kind, created_at)` and a definer `bump_rate(kind, max, window)` counting every attempt: `find_user` 30/h and 100/day, `request_follow` 50/day, reports 20/day, `username_available` 30/h. Make `report_user` return void and stay silent for unknown names. Keep declines as `status = 'declined'` and refuse re-requests to that person for 30 days.
4. **T6: moderation.** (a) Seed a reviewed `blocked_terms` list through the seed workflow. (b) Ship S7: email alert on `content_reports` insert, plus the admin view. (c) Add `profiles.suspended_at`, enforced in `social_eligible`, `find_user` and `shared_exhibit`. Needs founder approval (users data model). Until then the ban path is deleting the auth user with the service role, written down in the runbook. **Done 2026-12-14 (b, c):** suspension, moderator inbox and Resend alerts; (a) still needs a reviewed term list.
5. **T7: new migration.** `revoke update (terms_accepted_at) on public.profiles from authenticated;` and require the current `terms_version` in `social_eligible`.
6. **T8: app and SQL.** Report and Block on the result in `app/src/app/friends/find.tsx`; a Contact row (hello@fuit.app) in Settings; `report_shared_exhibit(p_token, p_reason)` plus a report link on the fuit.app exhibit page; for signed-in viewers, `shared_exhibit` returns nothing across a block.
7. **T9:** hold an old username in `reserved_usernames` for 30 days, allow one change per 30 days, and key connection actions on opaque ids from `my_connections`.
8. **T11, T12:** `curator = null` unless the owner is `18_plus`; match terms with `t.term = any(string_to_array(normalised, ' '))`; revoke `text_is_allowed` from `authenticated`.
9. **T10:** one plain line in the Social intro and the privacy policy: friends see which venues you visit and on which days.

## Must ship before the Dec 21 App Store submission

1. Fix 1 (day-boundary release, no outdoor works).
2. Fix 2 (no self-declared fallback after a Declared Age Range decline).
3. Fix 3 (rate limits, silent `report_user`, decline cooldown).
4. Fix 4 (a) and (b), plus (c) or the documented service-role ban path.
5. Fix 5 (terms grant).
6. Fix 6, in-app parts (find-result report and block, Settings contact).

If 1 to 5 are not merged and tested by Dec 20, submit with `hide-social-tab` on (spec section 12) and ship Social in v1.1. Fixes 7 to 9 and the exhibit-report parts of 6 land before the Jan 5 freeze.
