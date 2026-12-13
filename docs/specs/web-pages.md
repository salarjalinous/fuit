# Web pages on fuit.app

Status: plan, hosting choice pending founder sign-off. Owner: growth-lead (copy), privacy-counsel (policy review), release-engineer (hosting).

## Goal

Apple requires a privacy policy URL (App Store Connect and in the app) and a support URL before external TestFlight and submission. Target: live by Dec 26, ahead of the Dec 28 TestFlight milestone.

## Pages

| Path | Contents | Required by |
| --- | --- | --- |
| `/privacy` | Privacy policy: what we collect (account id from Apple or Google, captures, coarse map location, precise capture location kept 30 days then venue only, photos private unless opted in, PostHog product analytics with no location and IP discarded), why, retention, deletion, contact `hello@fuit.app`, children (13+), US state rights (CCPA/CPRA), no sale or sharing for ads | Apple 5.1.1, App Store Connect |
| `/support` | How to contact us (`hello@fuit.app`), FAQ (capture failed, location permission, delete account), how to report a work or a problem with a record, venue opt-out request | App Store Connect support URL |
| `/delete-account` | Steps to delete in the app, and an email path for people who cannot open the app | Google Play later; useful now |
| `/terms` | Terms of use, community rules for Theatrum text | Optional for Apple (standard EULA applies); needed before public exhibits |
| `/` | One screen: name, the Van Eyck line, App Store badge once live | Nice to have |

The privacy policy must match the App Store privacy label and `docs/PRD.md` sections 8 and 9. Any change to data practices updates all three.

## Hosting options

The repo is private, so GitHub Pages needs a paid GitHub plan. DNS stays at Porkbun so the Google Workspace mail records for `hello@fuit.app` are not touched.

| Option | Cost | Apex `fuit.app` with DNS at Porkbun | Notes |
| --- | --- | --- | --- |
| Netlify (recommended) | Free tier | Yes (ALIAS or A record) | Deploys `site/` from this repo on merge; HTTPS automatic (`.app` requires HTTPS) |
| Cloudflare Pages | Free | Only if nameservers move to Cloudflare | Moving DNS means recreating Workspace MX, SPF, DKIM records |
| GitHub Pages | GitHub Pro, about $4/month | Yes | Simplest if Salar upgrades GitHub anyway |
| Vercel Hobby | Free | Yes | Hobby plan is non-commercial; not a fit |

Recommendation: plain static HTML in `site/` (no framework), deployed by Netlify. Easy to move: the pages are four HTML files.

## Tasks

1. copywriter + privacy-counsel: draft `/privacy` and `/support` in `site/` from PRD sections 8 and 9. Done when counsel review notes are resolved.
2. release-engineer: connect Netlify to `site/`, add the DNS records at Porkbun, confirm HTTPS on `fuit.app/privacy` and `fuit.app/support`.
3. mobile-engineer: link the privacy policy from the profile screen, next to the analytics opt-out toggle.
4. privacy-engineer: fill in the App Store privacy label to match the policy.
