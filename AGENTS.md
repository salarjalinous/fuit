# Working on Fuit

Read `README.md` for layout and `docs/decisions.md` before changing architecture. App-specific Expo guidance is in `app/AGENTS.md`.

## Rules for every change

1. Keep tasks small and testable. Every change ships with tests and passes CI (`app`, `seed`, `db` jobs).
2. Add a `docs/decisions.md` entry for any architectural choice: decision, alternatives, why, reversibility.
3. Ask the founder before changing: auth, anything that stores or transmits user location, the data model for captures or users, third-party services that cost money or lock us in, bundle identifiers.
4. Never commit secrets. `EXPO_PUBLIC_*` values ship inside the app, so only RLS-protected public keys go there. The Supabase service role key lives only in GitHub Actions secrets.

## Art-side rules (non-negotiable, enforced in code and tests)

1. Never expose privately held works. Only `display_status in ('on_view', 'outdoor')` is readable by clients (RLS in `supabase/migrations`), and the app filters again before rendering.
2. Crowd corroboration is evidence, not title. Never assert ownership or authenticity as fact; show confidence and sources.
3. Images only from open-access sources, with `image_license` recorded. The database rejects an image without a license. Flag copyrighted works; the US has no freedom of panorama for sculpture.
4. Respect venue rules: no rewards for flash, restricted areas, or no-photo venues. Venues can opt out (`venues.opted_out`).
5. Human remains, sacred, and contested objects earn no points and get context. New works default to `sensitivity = 'needs_review'`; the seed flagger only routes records to a human review list.
6. Kora (later) requires an ownership attestation and labels AI-generated work.

## Location privacy defaults

- Foreground ("while using") location only. Background location is blocked in `app.json`.
- Map queries send a coordinate rounded to 3 decimals (about 110 m). Precise location is reserved for capture verification, under rules not yet decided.
