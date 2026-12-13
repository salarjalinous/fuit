# Ship review

Run by `chief-of-staff` before any store submission, any public build (TestFlight external, Play closed or open track), and any release that changes data handling. Each head signs off on its section. Verdict is **ship** or **fix first**; any blocker means fix first.

## 1. Engineering (engineering-lead, release-engineer)
- [ ] CI green on the release commit: `app`, `seed`, `db`, `agents` jobs.
- [ ] Release build installed on a real iPhone (and an Android device once Android is in scope); capture, map, profile, and streaks walked end to end.
- [ ] Crash-free on a 30-minute walk test with location on; no ANRs.
- [ ] Offline and no-permission states tested: location denied, camera denied, no network.
- [ ] Version and build numbers bumped; bundle ID matches the approved value.

## 2. Verification (verification-engineer, appsec-engineer)
- [ ] The Line rejects: gallery images, a photo of a screen or print where detectable, mock location, impossible travel, burst rate over the limit.
- [ ] Scoring runs server-side; the client cannot award itself points.
- [ ] Thresholds and false-reject rate documented from the field test.

## 3. Security and privacy (security-trust-lead, privacy-engineer)
- [ ] No secrets in the bundle (`EXPO_PUBLIC_*` reviewed); service role key absent from app and repo.
- [ ] RLS tests pass; private works unreadable by anon and authenticated roles.
- [ ] Data map current: every field collected, purpose, retention, who can read it.
- [ ] Apple privacy nutrition label and Google Play Data safety form match the data map exactly.
- [ ] In-app account deletion works and deletes or anonymizes captures per the retention rule.
- [ ] Background location still blocked; map coordinates still coarsened.
- [ ] Reporting and blocking work for any user-visible content (Theatrum, usernames).

## 4. Legal and platform (general-counsel, privacy-counsel, ip-counsel, platform-policy-reviewer)
- [ ] Privacy policy and terms published at stable URLs and linked in the app and both store listings.
- [ ] Age rating questionnaire answered; minimum age and COPPA posture decided and implemented.
- [ ] Permission strings specific and accurate (App Store 5.1.1).
- [ ] Every catalog image has a license on record; in-copyright works shown without images or with permission.
- [ ] App Review notes written: demo account, how to test capture away from NYC, why location is needed.
- [ ] Store listing makes no claim the app cannot back (no "authenticate art", no "verified owner").

## 5. Art-side (chief-curator, sensitivity-reviewer, provenance-researcher)
- [ ] Sensitivity review CSV cleared for every work in the launch catalog; no `needs_review` work earns points.
- [ ] Opted-out venues absent from map and capture.
- [ ] Copy says "reported" and shows sources and confidence; no ownership or authenticity asserted.
- [ ] No-photo and no-flash venues flagged; no reward paths there.

## 6. Design (design-lead)
- [ ] Permission priming screens precede every OS prompt.
- [ ] Accessibility: Dynamic Type, VoiceOver and TalkBack labels on core flows, 4.5:1 text contrast.
- [ ] Store screenshots match the build being submitted.
- [ ] Screens and store assets checked against `references/design-taste.md`; any deliberate exception noted.

## 7. Growth and finance (growth-lead, finance-ops-lead)
- [ ] Launch plan dated; support email and website live.
- [ ] Monthly cost at 1k, 10k, 100k users estimated; billing alerts set on every paid service.

## Output format

```
Verdict: ship | fix first
Blockers: <numbered, each with owner agent, file or setting, and the fix>
Fix soon: <numbered>
Notes: <numbered>
Checked and clean: <sections>
Days to Jan 14: <n>
```
