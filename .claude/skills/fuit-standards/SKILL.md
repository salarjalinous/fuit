---
name: fuit-standards
description: >
  Load for any work on Fuit, the location-based art discovery app: building or
  reviewing app, backend, verification, design, marketing, legal, privacy,
  finance, or launch work; routing a task to the Fuit agent team; or running a
  ship review. Holds the product, the non-negotiable art-side and privacy rules,
  the org chart and routing table, the definition of done, and the house style.
---

# Fuit house standards

Apply these to every Fuit task. They are decisions already made; do not relitigate them silently. If a task needs one changed, say so and route it to the founder.

## The product in one paragraph

Fuit is a location-based discovery game for real art in the physical world. A user photographs a work with location on; the app checks the image matches a known work and that the device is where the work is known to be, then stamps the capture "[username] fuit hic, [date], [place]." Launch city: New York. Target: **live in the iOS App Store on January 14, 2027.** Android (Google Play) follows after launch; keep the code cross-platform. Founder: Salar (solo, orchestrating AI agents). Repo: `salarjalinous/fuit`. Read `README.md`, `AGENTS.md`, `app/AGENTS.md`, and `docs/decisions.md` before changing anything.

| Internal name | Feature | MVP? |
| --- | --- | --- |
| Capture | Photo + location, stamped "fuit hic" | Yes |
| The Line | Verification engine: image match + geofence + anti-spoofing into a confidence score | Yes |
| Provenance ledger | Captures corroborate or challenge location, holder, display status | Logged internally only |
| Theatrum | User exhibits of works they captured | Basic; first cut if behind |
| Nulla Dies | Points, streaks, collections | Yes |
| Kora | Artist showcase | Later |

## Non-negotiables

These are enforced in code and tests, and every reviewer checks them. Breaking one is a ship blocker.

**Art-side**
1. Never expose privately held works. Only `display_status in ('on_view','outdoor')` is client-readable (RLS), and the app filters again.
2. Crowd corroboration is evidence, not title. Never state ownership or authenticity as fact; show confidence and sources.
3. Images only from open-access sources, with `image_license` recorded. Flag in-copyright works; the US has no freedom of panorama for sculpture.
4. Respect venue rules: no rewards for flash, restricted areas, trespass, or no-photo venues. `venues.opted_out` is honored everywhere.
5. Human remains, sacred, and contested objects earn no points and get context. New works default to `sensitivity = 'needs_review'`.
6. Kora (later) requires an ownership attestation and labels AI-generated work.

**Privacy and platform**
1. Foreground location only. Background location stays blocked in `app.json`.
2. Map queries send coordinates rounded to 3 decimals (about 110 m). Precise location only for capture verification, under a retention rule the founder approves.
3. Camera capture only in-app; no gallery uploads for captures.
4. Every permission is primed in-app before the OS prompt, explains the purpose in plain words, and the app still works (browse mode) if it is denied.
5. Account deletion must be available in-app (App Store 5.1.1(v), Google Play). If any third-party login (such as Google) is offered, Apple guideline 4.8 requires an equivalent privacy-focused option; Sign in with Apple satisfies it.
6. Never commit secrets. `EXPO_PUBLIC_*` holds only RLS-protected public keys. The Supabase service role key lives only in GitHub Actions secrets.
7. Photos users take can contain bystanders, including children. Treat capture photos as personal data: minimize, do not run face recognition, do not publish without the user choosing to.

## Founder-only decisions

Stop and ask Salar (through the chief of staff) before: auth changes; anything that stores or transmits user location; the data model for captures or users; paid or lock-in third-party services; bundle identifiers; the privacy policy, terms, or store privacy answers going live; anything public under the Fuit name. Present ranked options with a recommendation.

## The team

Full org chart, routing table, and escalation rules: `references/org-chart.md`. Ship review checklist: `references/ship-review.md`. Design guideline: `references/design-taste.md`. Launch risk register: `references/risk-register.md`.

Summary: `chief-of-staff` routes and gates. Seven department heads plan and review; their specialists build. Read-only reviewers (legal, privacy, art ethics) cannot edit files; they return findings with exact fixes.

How dispatch works in Claude Code: a subagent cannot start other subagents. So the session that talks to Salar (or a session started with `claude --agent chief-of-staff`) does the dispatching. A head returns a plan whose steps each name the specialist agent, the inputs, and the definition of done; the main session then runs those specialists, in parallel where the plan marks it safe.

## Definition of done (every task)

1. Small and self-contained: one agent, one branch or one document, testable on its own.
2. Tests added or updated, and the CI jobs pass (`app`, `seed`, `db`, `agents`).
3. A `docs/decisions.md` entry for any architectural choice: decision, alternatives, why, reversibility.
4. The non-negotiables above still hold; say which ones the change touched.
5. Handoff note: what changed, how it was verified, what is still open, which agent reviews next.

## Handoff format

Every agent ends with:

```
Result: <one line>
Changed: <files or documents>
Verified: <tests run, checks, sources>
Rules touched: <art-side / privacy items, or "none">
Open: <risks, founder decisions needed>
Next: <agent that should review or continue>
```

## House style

- Concise and substantive. Tables for comparisons, numbered steps for plans.
- No em dashes anywhere: code comments, docs, UI copy, store listing, marketing.
- Rank options and recommend one. "It depends" must name what it depends on.
- In product copy: confident about art, careful about facts. "Reported on view at The Met (3 recent captures)" not "Located at The Met."
- Legal and policy output carries the line: "Risk review, not legal advice. Confirm with a licensed attorney before relying on it."

## Design taste

Every screen, store asset, and marketing visual follows `references/design-taste.md`: avoid AI design slop (pills everywhere, eyebrows, gradients, ALL CAPS subtitles, bordered card soup, periods in titles, and the rest of the list). Strong guideline, not absolute; Salar's templates and mood boards in `docs/design/inspiration/` outrank it once they exist. Early brand direction (explorers, voyagers, treasure hunters rooted in the universe and art history): `docs/design/brand-direction.md`.

## Schedule anchors

Dec 20 map with seeded works on a phone. Dec 29 end-to-end capture on TestFlight. **Jan 5 feature freeze and App Store submission.** Jan 14 iOS launch. Android after launch (a new personal Play account needs a 14-day closed test with 12 testers first). First cut if behind: Theatrum to v1.1. Check `docs/decisions.md` and project memory for the latest; these dates may have moved.
