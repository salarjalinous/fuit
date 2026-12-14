# Fuit

A location-based discovery game for real art in the physical world. Every capture is a witness statement: "[username] fuit hic, [date], [place]."

Ship target: January 14, 2027. Launch city: New York.

## Layout

| Path | What it is |
| --- | --- |
| `app/` | Expo (React Native) app, TypeScript, Expo Router. iOS and Android from one codebase via dev builds and EAS. |
| `supabase/migrations/` | Postgres + PostGIS schema. Applied in filename order. |
| `supabase/tests/` | SQL tests for row-level security and the nearby-works query. |
| `seed/` | Catalog seed pipeline (Node 22, TypeScript). Runs in GitHub Actions. |
| `services/embedder/` | Image embedding service for The Line and the catalog embedding job (Python, open_clip, CPU). |
| `docs/PRD.md` | Product requirements: what Fuit is, who it is for, how every feature works. |
| `docs/decisions.md` | Decision log. Every architectural choice gets an entry. |
| `docs/specs/` | Feature specs (e.g. `events-feed.md`, the local art events feed). |
| `docs/setup.md` | Accounts and keys the founder needs to create. |

## Quick start

```bash
cd app && npm install && npm test        # unit tests
npx expo start                           # needs a development build on a device (see docs/setup.md)
```

Without Supabase or Mapbox keys the app runs on a bundled sample catalog and shows a list instead of the map.

## Checks

| Check | Command |
| --- | --- |
| App lint, types, tests | `cd app && npm run lint && npm run typecheck && npm test` |
| Seed types, tests | `cd seed && npm run typecheck && npm test` |
| Database | `DATABASE_URL=... scripts/test-db.sh` (empty Postgres 16 + PostGIS) |
| Embedder | `cd services/embedder && pip install -r requirements-dev.txt && python -m pytest -q` |

CI runs all four on every pull request.
