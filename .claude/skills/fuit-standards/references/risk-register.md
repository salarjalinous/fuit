# Launch risk register

Owner agents keep their rows current. The chief of staff reviews this list weekly and in every ship review. "Likelihood x impact" is H/M/L for the January 14 launch.

| # | Risk | L x I | Owner | Mitigation |
| --- | --- | --- | --- | --- |
| 1 | App Store rejection for vague location or camera purpose strings, missing account deletion, or missing Sign in with Apple | M x H | platform-policy-reviewer | Pre-submission audit against current guidelines; submit by Jan 5 to leave two review cycles |
| 2 | TestFlight external review or holiday-season App Review delays eat the buffer before Jan 14 | M x H | release-engineer | External TestFlight by Dec 29; submit by Jan 5; Android (and its 14-day Play closed test) deliberately after launch |
| 3 | Rejection or later takedown over user-generated content (public Theatrum, usernames) without report, block, and filtering | M x H | trust-safety-moderator | Report and block on every user-visible item; keep exhibits private by default at launch |
| 4 | Location data collected or retained beyond what the policy and store labels say | M x H | privacy-engineer | Single data map drives policy, Apple label, Play form; tests enforce coarsening and retention |
| 5 | Children under 13 use the app (COPPA) or capture photos of children | M x H | privacy-counsel | Decide age gate and rating; no face recognition; photos private by default |
| 6 | Biometric law exposure (Illinois BIPA, Texas CUBI, Washington) if image processing touches faces | L x H | privacy-counsel | Artwork embeddings only; crop or reject faces before any embedding; document it |
| 7 | Copyright claim over catalog images or user photos of in-copyright public sculpture | M x M | ip-counsel | Open-access images with license recorded; user photos stay personal by default; DMCA agent and takedown flow |
| 8 | Exposing where a privately held work sits | L x H | provenance-researcher | RLS plus app filter plus tests; provenance views internal only |
| 9 | Points awarded for human remains, sacred objects, or in no-photo venues | M x M | sensitivity-reviewer | `needs_review` default; review CSV cleared before launch; venue photo policy enforced server-side |
| 10 | Location spoofing and farmed captures | H x M | verification-engineer | Mock-location checks, server-side scoring, rate limits, impossible-travel checks |
| 11 | The Line too strict (honest captures rejected) or too loose in real galleries | H x M | verification-engineer | NYC field test before freeze; tunable thresholds; manual review queue |
| 12 | Museums object to the app or to rewards inside their galleries | M x M | growth-lead | Venue opt-out live at launch; outreach note to the first venues; no flash rewards |
| 13 | Paid service costs spike at launch (maps, embedding host, storage) | M x M | finance-ops-lead | Billing alerts and hard caps; cost model per 1k users |
| 14 | Schedule slip past Jan 5 freeze | H x H | chief-of-staff | Weekly status; Theatrum is the first cut; no new scope after Dec 29 |
| 15 | Secret leaked into the app bundle or repo | L x H | appsec-engineer | Secret scanning in CI; only public keys in `EXPO_PUBLIC_*` |
| 16 | Trademark conflict over "Fuit" | L x M | ip-counsel | Knockout search done Dec 13 (no live FUIT mark); decide whether to file before launch |
