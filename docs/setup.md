# Founder setup

Steps only the founder can do (accounts, keys, secrets), in order. Accounts already open (2026-12-13): Apple Developer (individual), Expo (`salars-team`), Supabase, Mapbox, PostHog (US), GitHub, domain `fuit.app`, Google Workspace (`hello@fuit.app`).

Rules: never paste a key into chat or commit it. Public keys (`EXPO_PUBLIC_*`) go in EAS environment variables. Server keys go in GitHub repository secrets. Save every password in your password manager.

Goal for Dec 20: the app on your iPhone showing seeded NYC works on the map.

## Batch 1: projects and public keys

1. **Expo project.** Open [expo.dev/accounts/salars-team](https://expo.dev/accounts/salars-team), click New project, name it `fuit` (the slug must be `fuit` to match `app/app.json`). The onboarding project `salar` can be deleted later. Claude then commits `owner` and `extra.eas.projectId` to `app/app.json`.
2. **Supabase project.** Open [supabase.com/dashboard/new](https://supabase.com/dashboard/new). Create organization `Fuit` on the Free plan, then project `fuit`, region **East US (North Virginia)**. Click Generate a password and save it in your password manager. Leave the Data API on.
3. **Mapbox public token.** Open [console.mapbox.com/account/access-tokens](https://console.mapbox.com/account/access-tokens/) and copy the Default public token (starts with `pk.`). No secret download token is needed any more.
4. **PostHog project key.** Open [us.posthog.com/settings/project-details](https://us.posthog.com/settings/project-details) and copy the Project API key (starts with `phc_`). While there, set these project settings: Session replay off; Autocapture off (web only, but keep it off); "Discard client IP data" on.
5. **EAS environment variables.** Open the `fuit` project on expo.dev, then Environment variables, and add each one for all three environments (development, preview, production), visibility Plain text:
   - `EXPO_PUBLIC_MAPBOX_TOKEN` = the `pk.` token
   - `EXPO_PUBLIC_POSTHOG_KEY` = the `phc_` key
   - `EXPO_PUBLIC_SUPABASE_URL` = Supabase > Project Settings > Data API > Project URL
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` = Supabase > Project Settings > API Keys > **Publishable** key (`sb_publishable_...`). Never the secret key.

## Batch 2: database and seed (GitHub secrets)

Add three repository secrets at [github.com/salarjalinous/fuit/settings/secrets/actions](https://github.com/salarjalinous/fuit/settings/secrets/actions) (New repository secret):

| Secret | Where to find it |
| --- | --- |
| `SUPABASE_DB_URL` | Supabase > Connect (top bar) > Connection string > **Session pooler**. Replace `[YOUR-PASSWORD]` with the database password. |
| `SUPABASE_URL` | Same Project URL as above |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Project Settings > API Keys > **Secret** key (`sb_secret_...`). Server only. |

Then run two workflows from [the Actions tab](https://github.com/salarjalinous/fuit/actions):

1. **Deploy database**: Run workflow with "Apply" checked. Applies `supabase/migrations` (PostGIS, catalog tables, RLS).
2. **Seed catalog**: Run workflow with "load" checked. Loads public-domain, on-view Met works. Download `met-seed` from the run and skim `met-review.csv` (works routed to sensitivity review).

## Batch 3: first build on your iPhone

On your Mac, in Terminal (needs Node 22: `brew install node@22` if missing):

```sh
git clone https://github.com/salarjalinous/fuit.git
cd fuit/app
npm ci
npx eas-cli@latest login
npx eas-cli@latest device:create
```

`device:create` shows a QR code: open it on the iPhone and install the profile (Settings > General > VPN & Device Management). Then:

```sh
npx eas-cli@latest build --profile preview --platform ios
```

Sign in with your Apple ID when asked and let EAS create the certificate and provisioning profile. When the build finishes (about 15 to 25 minutes), open the build link on the iPhone and install. If iOS asks, turn on Settings > Privacy & Security > Developer Mode.

The preview build runs on its own. For day-to-day development use `--profile development` once, then `npx eas-cli@latest env:pull --environment development` and `npx expo start` on the same Wi-Fi.

## Later (before Dec 28 TestFlight)

- App Store Connect app record: [appstoreconnect.apple.com/apps](https://appstoreconnect.apple.com/apps), New App, platform iOS, name Fuit, bundle ID `app.fuit.mobile`, SKU `fuit-ios`. Needs a privacy policy URL and support URL (see `docs/specs/web-pages.md`).
- Sign in with Apple and Google OAuth clients (auth task).
- Billing alerts on Supabase, Mapbox, PostHog, Expo.
