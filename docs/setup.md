# Founder setup

Steps only the founder can do (accounts, billing, secrets). Each one unblocks a specific piece.

| # | Step | Unblocks | Cost |
| --- | --- | --- | --- |
| 1 | Create an Expo account and run `cd app && npx eas-cli@latest init` on your machine. This writes the EAS project ID into `app.json`; commit it. | Cloud builds | Free tier |
| 2 | Create a Mapbox account, make a public token (default scopes), put it in `app/.env.local` as `EXPO_PUBLIC_MAPBOX_TOKEN` and in EAS env vars. | The map | Free tier (mobile MAU limit applies) |
| 3 | Create a Supabase project (US East). Enable PostGIS under Database, Extensions. Apply `supabase/migrations/` (SQL editor or `supabase db push`). | Real catalog | Free tier to start |
| 4 | Add GitHub repo secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then run the "Seed catalog" workflow with `load` checked. | Met works on the map | Free |
| 5 | Put the Supabase URL and anon key in `app/.env.local` and EAS env vars as `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. | App reads the catalog | Free |
| 6 | Build and install: `npx eas-cli@latest build --profile development --platform android` (or `ios`, which needs your Apple Developer account and device registration). Then `npx expo start` on your machine. | Dec 20 milestone | Included |

Review the sensitivity CSV from each seed run (`met-review.csv` in the workflow artifact) before launch.
