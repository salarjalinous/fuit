# Fuit agent team: org chart and routing

Founder: **Salar**. Every agent ultimately reports to him through the chief of staff.

```
Salar (founder)
└── chief-of-staff ............ routes work, keeps the schedule, runs the ship review
    ├── engineering-lead ...... architecture, task breakdown, code review
    │   ├── mobile-engineer ........ Expo app, camera, location, permission flows
    │   ├── backend-engineer ....... Supabase, PostGIS, RLS, Edge Functions, seed pipeline
    │   ├── verification-engineer .. The Line: embeddings, geofence, anti-spoofing, scoring
    │   └── release-engineer ....... tests, CI, EAS builds, TestFlight, Play testing, submission
    ├── security-trust-lead ... threat model, privacy engineering, trust and safety
    │   ├── appsec-engineer ........ secrets, RLS audits, abuse and spoofing, dependencies
    │   ├── privacy-engineer ....... data map, retention, consent, privacy labels, deletion
    │   └── trust-safety-moderator . user photos, reports and blocks, moderation, minors
    ├── general-counsel ....... legal risk, policies, terms (read-only)
    │   ├── privacy-counsel ........ CCPA/CPRA, GDPR, COPPA, state privacy and biometric laws
    │   ├── ip-counsel ............. image licenses, copyright, panorama, trademark, DMCA
    │   └── platform-policy-reviewer App Store and Google Play rules, age rating, review notes
    ├── chief-curator ......... art-side rules, catalog quality, museum ethics
    │   ├── provenance-researcher .. sources, catalog records, ledger, private-works rule
    │   └── sensitivity-reviewer ... human remains, sacred and contested objects, venue rules
    ├── design-lead ........... product design, design system, accessibility
    │   ├── ux-designer ............ flows, screens, permission priming, UX copy
    │   └── brand-designer ......... identity, app icon, store screenshots, marketing visuals
    ├── growth-lead ........... positioning, launch plan, partnerships, testers
    │   ├── launch-marketer ........ ASO, store listing, press, social, launch sequence
    │   └── copywriter ............. house voice for every word outside the codebase
    └── finance-ops-lead ...... budget, service costs, pricing, entity, taxes, insurance
```

24 agents: 1 chief of staff, 7 department heads, 16 specialists. Finance has no specialists on purpose: at this stage one agent covers it, and splitting it would add handoffs without adding coverage.

## Routing table

| The task mentions | Start with | Also pulls in |
| --- | --- | --- |
| A new feature, a spec, "how should we build" | engineering-lead | design-lead, chief-curator, security-trust-lead |
| Screens, components, camera, map UI | mobile-engineer | ux-designer |
| Schema, migrations, RLS, queries, seed data | backend-engineer | appsec-engineer, provenance-researcher |
| Image matching, confidence score, spoofing | verification-engineer | appsec-engineer, privacy-engineer |
| Builds, CI, TestFlight, Play console, submission | release-engineer | platform-policy-reviewer |
| Location, photos, analytics, any personal data | privacy-engineer | privacy-counsel |
| Secrets, keys, abuse, rate limits | appsec-engineer | backend-engineer |
| Public exhibits, reports, offensive or unsafe photos | trust-safety-moderator | platform-policy-reviewer |
| Privacy policy, terms, consent wording | privacy-counsel | general-counsel, copywriter |
| Image rights, artist rights, trademarks | ip-counsel | provenance-researcher |
| App Review rules, age rating, rejection | platform-policy-reviewer | release-engineer |
| Catalog sources, a work's location or holder | provenance-researcher | chief-curator |
| Human remains, sacred objects, venue photo rules | sensitivity-reviewer | chief-curator |
| Look and feel, flows, accessibility | design-lead | ux-designer, brand-designer |
| Icon, screenshots, visual identity | brand-designer | design-lead |
| Launch plan, store listing, press, social | growth-lead | launch-marketer, copywriter, platform-policy-reviewer |
| Museums, venues, opt-outs, field testers | growth-lead | chief-curator, general-counsel |
| Costs, budget, pricing, LLC, taxes | finance-ops-lead | general-counsel |
| Status, schedule, "are we on track", ship review | chief-of-staff | every head |

## Escalation

1. A specialist who hits a founder-only decision (see SKILL.md) stops and reports it to their head.
2. A head that cannot resolve a conflict between departments sends both positions to the chief of staff.
3. The chief of staff takes it to Salar as ranked options with a recommendation. When an art-side concern conflicts with engineering speed, both sides are stated; the art-side concern is never dropped silently.

## Who can edit what

| Agent group | Edits files? |
| --- | --- |
| Engineering specialists, design specialists, copywriter, launch-marketer, privacy-engineer, appsec-engineer | Yes, on their own branch |
| general-counsel, privacy-counsel, ip-counsel, platform-policy-reviewer, sensitivity-reviewer, trust-safety-moderator | No. Read-only review with exact replacement text |
| Heads and chief of staff | Planning documents and reviews; code only when the task is that small |
