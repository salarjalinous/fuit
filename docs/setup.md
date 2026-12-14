# Founder setup

Steps only the founder can do (accounts, keys, secrets), in order. Accounts already open (2026-12-13): Apple Developer (individual), Expo (`salars-team`), Supabase, Mapbox, PostHog (US), GitHub, domain `fuit.app`, Google Workspace (`hello@fuit.app`).

Rules: never paste a key into chat or commit it. Public keys (`EXPO_PUBLIC_*`) go in EAS environment variables. Server keys go in GitHub repository secrets. Save every password in your password manager.

Goal for Dec 20: the app on your iPhone showing seeded NYC works on the map.

## Batch 1: projects and public keys

1. **Expo project.** Done 2026-12-13: project `fuit` under `salars-team`, linked in `app/app.json`.
2. **Supabase project.** Done 2026-12-13: project `fuit` (ref `xauvpnbccfoupzoizmll`), East US, Free plan.
3. **Mapbox public token.** Done.
4. **PostHog project key.** Done; session replay off, client IP discarded.
5. **Public keys.** Done: Mapbox, PostHog, Supabase URL and publishable key are in the `base` profile of `app/eas.json` (all public by design). For local `npx expo start`, copy them into `app/.env.local`.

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

## Capture backend (Edge Functions, embedder, sign-in)

GitHub repository secrets live at https://github.com/salarjalinous/fuit/settings/secrets/actions.

1. Modal: sign up at https://modal.com/signup (GitHub login works). Create a token at https://modal.com/settings/tokens and add it as secrets `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`.
2. Add secret `EMBEDDER_TOKEN`: any random string of 32+ characters (for example from `openssl rand -hex 24`). Nobody needs to remember it.
3. Supabase: create an access token at https://supabase.com/dashboard/account/tokens and add it as `SUPABASE_ACCESS_TOKEN`. Add `SUPABASE_PROJECT_REF` (the id in your project URL, `supabase.com/dashboard/project/<ref>`).
4. Sign in with Apple: Supabase > Authentication > Sign In / Providers > Apple. Turn it on and put `app.fuit.mobile` in Client IDs. Leave the secret key empty (native iOS sign-in only needs the bundle id). EAS adds the Sign in with Apple capability to the App ID on the next build.
5. Run the workflows in this order from the Actions tab: `Deploy database` (Apply checked), `Deploy Edge Functions`, `Deploy embedder (Modal)`, then `Embed catalog`.
6. App Attest Team ID: find your 10-character Team ID at https://developer.apple.com/account under Membership details. In Supabase go to Edge Functions > Secrets (`supabase.com/dashboard/project/<ref>/functions/secrets`) and add `APPLE_TEAM_ID` with that value. It is not secret, but the functions refuse to register devices without it (`register-attest` answers `app_attest_not_configured`) and every capture stays pending. Leave `APP_ATTEST_ALLOW_DEV` unset: the app always uses Apple's production App Attest environment.
7. New iOS build: App Attest adds a native module and the App Attest entitlement, so run a new EAS build (an OTA update alone cannot turn it on; older builds keep capturing, unattested). EAS should add the App Attest capability to the `app.fuit.mobile` identifier when it syncs capabilities. If the build fails on the provisioning profile, turn on App Attest for `app.fuit.mobile` at https://developer.apple.com/account/resources/identifiers/list and build again. The same build adds Declared Age Range (the Social age check, entitlement `com.apple.developer.declared-age-range`); if provisioning complains about it, turn on Declared Age Range for the same identifier too.

Field testers: captures reach verified only with a valid App Attest assertion (a real iPhone on a build with step 7) or for accounts listed in the Edge Function secret `TRUSTED_TESTER_IDS` (comma-separated auth user ids), which covers simulators and Android. Everyone else lands in pending.

Until the embedder is deployed, captures are recorded as pending with reason `embedder_unavailable`.

## Google sign-in (iPhone and Android)

The app signs in with Google through Supabase in the system browser sheet, so there is no Google SDK or app-specific client ID. You need one Google OAuth client of type Web application.

1. Open https://console.cloud.google.com, signed in as hello@fuit.app, and create a project named `Fuit`.
2. Go to **Google Auth Platform** > **Branding** and click **Get started**. App name `Fuit`, support email `hello@fuit.app`, audience **External**, contact email `hello@fuit.app`. Under **Authorized domains** add `supabase.co` (and `fuit.app` once the site is live).
3. **Data access**: keep the default `openid`, `email` and `profile` scopes. They are non-sensitive, so no Google verification review is needed.
4. **Clients** > **Create client** > **Web application**, name `Supabase`. Under **Authorized redirect URIs** add `https://xauvpnbccfoupzoizmll.supabase.co/auth/v1/callback`. Create it and copy the Client ID and Client secret.
5. In Supabase: **Authentication** > **Sign In / Providers** > **Google**. Turn it on, paste the Client ID into **Client IDs** and the secret into **Client Secret**, and save. Paste the secret yourself, never in chat.
6. **Audience**: while the app is in Testing, only test users you add (up to 100) can sign in, which is fine for TestFlight. Before launch, click **Publish app**; Google then asks for the privacy policy URL on fuit.app.

`fuit://auth/callback` must be in Supabase **Authentication** > **URL Configuration** > **Redirect URLs** (already added).

## Moderation (report emails and moderator accounts)

Reports land in the in-app Moderation screen (Account > Moderation, moderators only) and as an email to you within a minute or so. About 10 minutes.

1. Resend: sign up at https://resend.com (free tier, 100 emails a day). Go to **Domains** > **Add domain**, enter `fuit.app`. Resend shows a few DNS records (DKIM and a `send` subdomain). Add them in Porkbun under **DNS** for fuit.app, then click **Verify** in Resend. They sit on subdomains, so Google Workspace mail for hello@fuit.app is untouched.
2. In Resend **API Keys** > **Create API key**, permission **Sending access**, domain `fuit.app`. Copy it; paste it only into Supabase, never in chat.
3. Supabase > Edge Functions > Secrets (`supabase.com/dashboard/project/<ref>/functions/secrets`): add `RESEND_API_KEY` (the key), `MODERATION_EMAILS` (where alerts go, comma-separated, for example `hello@fuit.app` plus your backup moderator), and optionally `ALERT_FROM` (default `Fuit Moderation <alerts@fuit.app>`).
4. Run **Deploy Edge Functions** from the Actions tab so `report-alert` goes live.
5. Make yourself (and your backup) a moderator: in Supabase **SQL Editor** run
   `insert into public.moderators (user_id) select id from public.profiles where username in ('your_username');`
   Remove someone with `delete from public.moderators where user_id = (select id from public.profiles where username = 'their_username');`

If Resend is down or the key is missing, the report is still saved and shows in the Moderation screen; the email goes out with the next report.
