# App Store submission: Fuit for iOS

Status: draft for Salar, 2026-12-14. Owner: growth-lead (listing), privacy-engineer (privacy answers), platform-policy-reviewer (age rating, review notes). Nothing here is entered in App Store Connect or published without Salar's approval.

Submission target: **Dec 21, 2026** (moved up from the Jan 5 freeze in the standards skill). Bundle ID `app.fuit.mobile`, iOS only, iPhone only (`supportsTablet: false`), version 1.0.0.

Risk review, not legal advice. Confirm with a licensed attorney before relying on it.

Sources read: `docs/PRD.md`, `docs/specs/app-structure.md`, `docs/specs/capture.md`, `docs/specs/web-pages.md`, `docs/decisions.md`, `app/app.json`, `app/package.json`, `app/src/lib/analytics/*`, `app/src/lib/auth/apple.ts`, `app/src/app/account.tsx`, `app/src/app/(tabs)/*`, `app/src/lib/social/api.ts`, `supabase/migrations/*`, `supabase/functions/verify-capture/handler.ts`, `supabase/functions/delete-account/index.ts`, and Apple's age rating reference (fetched 2026-12-14).

## 1. Listing text

Character counts were checked with a script. Apple counts characters, not bytes.

### App name (30)

| Rank | Name | Chars | Note |
| --- | --- | --- | --- |
| 1 (recommended) | Fuit: Find Real Art in NYC | 26 | Says what and where. Rename to drop "in NYC" when a second city ships |
| 2 | Fuit: Real Art Near You | 23 | Ages better, weaker for New York searches |
| 3 | Fuit | 4 | Clean, but gives search nothing |

### Subtitle (30)

| Rank | Subtitle | Chars |
| --- | --- | --- |
| 1 (recommended) | Collect art you see in person | 29 |
| 2 | Walk to it. Capture it there | 28 |

### Promotional text (170)

Editable at any time without a new build.

> Find paintings, sculpture and monuments reported on view near you in New York. Walk there, capture the work, and get your stamp: fuit hic, the day, the place.

(158 characters)

### Description (under 4,000)

> In 1434 Jan van Eyck signed a painting "Jan van Eyck fuit hic": Jan van Eyck was here. Fuit gives you the same line for every work of art you go and see in person.
>
> Fuit is a map and a logbook for real art in New York. Find a painting, sculpture, monument or mural near you, walk there, and photograph it in the app. Fuit compares your photo with the work it expects at that spot and checks that your phone is where the work is reported to be. When both line up, your capture is stamped: your username, fuit hic, the date, the place.
>
> WHAT YOU CAN DO
>
> Home: one artwork and one sourced line of art history each day, with where the work is reported on view.
>
> Explore: a map and list of works reported on view in museums and outdoors across the city. Only works the public can actually go and see are shown.
>
> Capture: open the camera when you are near a work. Photos are taken in the app only, with the flash off.
>
> Field notes: after a capture, say how the visit felt in a tap or a few words. Notes rate the visit, never the art, and stay private.
>
> Exhibits: arrange works you captured into your own small exhibit with a title and notes, and share it by private link if you want to.
>
> Streaks and collections: keep a weekly streak, earn points for first captures and new places, and fill collections. Points stay small. The art comes first.
>
> Friends: follow people you know and see which works they went to see, by venue and day, at least a day later. Friends only, and only for people 18 and over.
>
> Your eye: after five captures, a short private note on what you keep going back to.
>
> HOW WE TREAT EVIDENCE
>
> A stamp records that a capture passed our checks. It is not a statement that a work is authentic, who owns it, or that it will be on view when you arrive. Where a work is shown comes from open museum collections, city public art records and crowd-corroborated evidence from recent captures, and we show it as "reported on view." If something has moved, you can tell us.
>
> Images of artworks come from open-access sources and carry their license. Fuit is independent and is not affiliated with or endorsed by any museum or venue. Venues can ask to be left out, and we honor photo rules: where photography is not allowed, capture is off.
>
> PRIVACY
>
> Fuit uses your location only while the app is open. The map uses an approximate position. Your precise position is used to check a capture and is deleted after 30 days; after that we keep only the venue. Your photos are private to you. Sign in is with Apple, and we do not ask for your name or email. Product analytics never include your location, and you can delete your account and everything in it from Profile at any time.
>
> Fuit is mapping New York first. Outside the city you can still browse New York and read the daily brief.
>
> Privacy policy: https://fuit.app/privacy
> Support: https://fuit.app/support

(about 2,860 characters; checked under 4,000. No em dashes. The ALL CAPS section labels are a store-text convention for scanning in a plain-text field; switch to sentence case if Salar prefers, per design-taste item 18.)

Claims checked against the code:

| Claim in the copy | Where it holds |
| --- | --- |
| Map uses an approximate position | `coarsen` to 3 decimals before `nearby_works` (decision 2026-12-13) |
| Precise position deleted after 30 days, venue kept | `capture_location.purge_after`, `purge_capture_locations()` |
| Photos private | `captures.photo_public default false`; no app UI sets it yet |
| No name or email | `requestedScopes: []` in `app/src/lib/auth/apple.ts` |
| Analytics never include location | `disableGeoip`, `scrubEvent` in `app/src/lib/analytics` |
| Friends 18+, venue and day, 24 h later | `friends_activity`, `set_age_band` (decision 2026-12-14) |
| Capture off where photography is not allowed | `venue_no_photo` hard fail, camera disabled |
| Delete from Profile | Profile gear opens `/account`, "Delete account" |

### Keywords (100)

> museum,gallery,painting,sculpture,mural,monument,public art,art history,walk,tour,culture,manhattan

(99 characters.) No competitor names, no words already in the recommended name or subtitle (Apple indexes those), no spaces after commas. Swap `manhattan` for `new york` only if the name drops "NYC".

### Categories

| Rank | Primary | Secondary | Why |
| --- | --- | --- | --- |
| 1 (recommended) | Travel | Education | Fuit's job is getting people out to places; Travel is where museum and city-guide apps sit and is less crowded than Games. Education fits the daily art-history brief |
| 2 | Lifestyle | Travel | Broader, weaker intent |
| 3 | Games (Adventure) | Travel | Matches the game loop but sets game expectations (Game Center, IAP) and puts Fuit beside fictional-content games |

## 2. Screenshot plan

Six frames, iPhone only. Upload at the 6.9 inch size (1320 x 2868 or 1290 x 2796 portrait); App Store Connect scales down for smaller iPhones. Confirm current sizes on Apple's [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications) before export.

Rules for every frame:
- Real app screens from a production build, signed in with a real account that has real captures. No "Sample until sign-in arrives" text (it appears in the current reference shots and must not ship in store art).
- Caption sits above the screen on a flat paper ground in the Logbook palette, sentence case, no trailing period, no gradient, no device frame needed. EB Garamond for the caption, matching the app.
- Artwork images are open-access with their credit line visible where the screen shows it. Never cropped, tinted, or overlaid with text.
- No museum logos. Venue names appear only as the app itself shows them (factual place labels), never in captions.
- Status bar clean (full battery, 9:41).

| # | Screen | Caption | Reference in `/mnt/project-files/screens/` (read only) | Gap |
| --- | --- | --- | --- | --- |
| 1 | Home daily brief: date title, full artwork, sourced quote, "Reported on view at ..." link | One work of art and one true line, every day | `five-tabs-v1/light-home.png` | Recapture without sample labels |
| 2 | Explore map with clustered pins over Manhattan | See what is on view near you | `five-tabs-v1/light-explore.png` | Use a frame where pins are dense and the location puck shows at street level, not at a private address |
| 3 | Capture: camera framing a work (or Works in range list if camera framing looks staged) | Go and see it. Capture it there | `five-tabs-v1/light-capture.png` | Camera frame needs a real on-site shot at a venue where photography is allowed; check no bystander faces are visible |
| 4 | Stamp result: "username fuit hic, date, place", work title, "Look closer" line | Your name, fuit hic, the day, the place | None | No reference exists. Capture on a real verified capture, not the dev-only `?demo=verified` route |
| 5 | Profile with Your eye paragraph and "Based on N captures" | A private note on what you keep returning to | `five-tabs-v1/light-profile.png` | Recapture with a real account of 5+ captures |
| 6 | Theatrum exhibit view with title, intro and ordered works | Arrange what you saw into your own exhibit | `theatrum-v1/exhibit-editor.png`, `theatrum-v1/capture-exhibits.png` | Exhibit view (not editor) preferred. The Jan 2 Theatrum go/no-go falls after a Dec 21 submission, so confirm Theatrum ships in 1.0 before using this frame |

Optional app preview video (15 to 30 s, real footage): walk up, open camera, stamp. Recommended because it also serves as the demo for App Review (section 5).

## 3. App Privacy (nutrition label)

Answers based on what the code collects as of 2026-12-14. Apple counts data as "collected" when it leaves the device and is kept longer than needed to answer the request in real time. Tracking: **No** for every type (no data is combined with other companies' data for ads, no data broker sharing, no IDFA, no ATT prompt).

| Apple data type | Collected | Linked to user | Purposes | Evidence in code | Confidence |
| --- | --- | --- | --- | --- | --- |
| Contact Info: Name, Email, Phone, Address, Other | No | | | Sign in with Apple with `requestedScopes: []` | High. Check that Supabase `auth.users.email` stays empty for real Apple sign-ins |
| Location: Precise Location | **Yes** | Yes | App Functionality (includes fraud prevention) | `capture_location` stores the fix and accuracy, purged 30 days after capture; offline queue holds the fix on device up to 24 h | High |
| Location: Coarse Location | **Yes** | Yes | App Functionality | `captures.venue_id` is kept for the life of the capture; for outdoor works `work_id` pins a location. The map's rounded coordinate goes to `nearby_works` but is not stored by our schema | Medium: see flag F2 |
| User Content: Photos or Videos | **Yes** | Yes | App Functionality | Private bucket `captures/{user_id}/{capture_id}.jpg`; photo also sent to the embedder (Modal) for matching; for captures we could not recognize at a venue, only the image embedding is kept, up to 1 year (`capture_fingerprints`) | High |
| User Content: Other User Content | **Yes** | Yes | App Functionality | Field notes (`capture_notes`), exhibit titles, intros and notes, profile `bio`, report details (`content_reports.details`) | High |
| User Content: Emails or Text Messages, Audio, Gameplay Content, Customer Support | No | | | No messaging; `microphonePermission: false`; support is by email outside the app | High. If Salar counts captures and points as "Gameplay Content", add it (linked, App Functionality) |
| Identifiers: User ID | **Yes** | Yes | App Functionality, Analytics | Supabase user id, username; PostHog `identify(userId)` | High |
| Identifiers: Device ID | **Yes** (recommended) | Yes | App Functionality, Analytics | App Attest key id per device install (`device_attest_keys`); PostHog anonymous install id merged on identify | Medium: see flag F3 |
| Usage Data: Product Interaction | **Yes** | Yes | Analytics | PostHog events in `events.ts`, screen paths, app lifecycle events | High |
| Usage Data: Advertising Data, Other Usage Data | No | | | No ads | High |
| Diagnostics: Crash Data, Performance Data | No | | | No crash SDK in `package.json`; PostHog exception capture not enabled | Medium: re-check before submit if Sentry or EAS crash reporting is added |
| Diagnostics: Other Diagnostic Data | **Yes** (recommended) | Yes | Analytics | PostHog attaches device model, OS version and app version to events | Medium |
| Sensitive Info, Health and Fitness, Financial, Purchases, Browsing History, Search History, Contacts | No | | | Follows are in-app relationships, not read from the device; username search (`find_user`) is not stored | Medium for Contacts: see flag F5 |
| Other Data Types | **Yes** | Yes | App Functionality | Age band (`profiles.age_band`); motion summary (`accel_std`, `gyro_rms` in `captures.signals`) for anti-spoofing | High |

Known facts reflected above: precise location kept 30 days then venue only; photos private unless the user opts in; username and age band stored; PostHog with GeoIP off and no location properties (`scrubEvent` drops location-like keys at any depth).

### Flags (unsure or needs action before the label is final)

| # | Flag | Recommendation |
| --- | --- | --- |
| F1 | **Resolved 2026-12-14: telemetry is now off** (`Mapbox.setTelemetryEnabled(false)` in `app/src/components/works-map.tsx`). Original finding: **Mapbox telemetry is not turned off.** `@rnmapbox/maps` is used with `LocationPuck` and no telemetry call in `app/src`. Mapbox's mobile SDKs collect device location for their own telemetry unless disabled, and Mapbox requires apps to offer a telemetry opt-out. Apple holds us responsible for third-party SDK collection | Rank 1: disable Mapbox telemetry in code before the submission build (engineering task, small). Rank 2: keep it, declare the location Mapbox collects (types and purposes per Mapbox's App disclosure FAQ, not yet read), and add an in-app telemetry opt-out. Rank 1 keeps the label and privacy policy honest and simple |
| F2 | Coarse location from the map query: the rounded coordinate is sent in an RPC body. Our schema does not store it, but Supabase platform logs may record request metadata | Declare Coarse Location anyway (the venue history already requires it), so the label is right either way |
| F3 | Device ID is a judgment call. App Attest key ids and PostHog install ids are per-install identifiers, not IDFA or IDFV | Declare it. Over-declaring a low-risk type costs little; under-declaring is a rejection or a policy problem |
| F4 | Analytics opt-out: the PRD and privacy policy plan promise a settings toggle, and `profiles.analytics_opt_out` exists, but `account.tsx` has no toggle and nothing calls `setAnalyticsOptOut` | Add the toggle before submission, or remove the promise from the privacy policy |
| F5 | Apple's Contacts type mentions "social graph". Fuit's follow graph is built in the app, not imported | Answer No; revisit if contacts upload or phone matching is ever added |
| F6 | Offline queue sits in the document directory, which iCloud and device backups include (decision 2026-12-14, open item) | Not a label change (Apple does not count the user's own backups), but mention it in the privacy policy |
| F7 | `photo_public` has no UI yet, so no photo can be public today | Label is unchanged when the opt-in ships, because photos are already declared |

## 4. Age rating questionnaire

Apple's current questionnaire (iOS 26 scale: 4+, 9+, 13+, 16+, 18+), including the social media questions required for submissions since September 2026.

| Question | Answer | Why |
| --- | --- | --- |
| Cartoon or fantasy violence, realistic violence, prolonged graphic violence | None | |
| Sexual content or nudity; graphic sexual content | None (see note) | Catalog includes classical nudes (for example a kouros in the Profile reference shot). Apple's descriptor targets sexual content; museum-context nudity in open-access art is usually rated None. Flag for platform-policy-reviewer |
| Profanity or crude humor | None | Text filter on usernames, notes, titles |
| Horror or fear themes | None | Human remains are context-only with no points; no horror framing |
| Mature or suggestive themes | None | |
| Alcohol, tobacco, drug use or references | None | |
| Medical or treatment information; health or wellness topics | None | |
| Simulated gambling, contests, loot boxes | None | Points are not prizes; no purchases |
| Guns or other weapons | None | Arms and armor may appear as catalog objects; incidental, not depicted use |
| In-app controls: Parental controls | No | |
| In-app controls: Age assurance | **Yes** | Declared Age Range API on iOS 26+, plain question fallback; gates Social at 18+ |
| Capabilities: Unrestricted web access | No | Links open in Safari via `Linking.openURL` (terms, work source pages); no in-app browser |
| Capabilities: User-generated content | **Yes** | Usernames, bios, field notes shared with friends, exhibit titles and notes shared by link |
| Capabilities: Messaging and chat | No | No direct messages or public posting |
| Capabilities: Social media | **Yes** | Social tab is a feed of followed users' activity. Friends only, but answering No risks a metadata rejection |
| Capabilities: Social media disabled for users under 13 | **Yes** | Disabled under 18, via Declared Age Range |
| Capabilities: Shared location | **Yes** (recommended, conservative) | Friends see venue and day, at least 24 h later. Apple's definition includes approximate location shared with a group. In the US table it does not raise the rating above what Social media already sets |
| Capabilities: Advertising | No | |
| Made for Kids | No | |

**Expected rating: 13+** in the US (Social media sets 13+; nothing reaches 16+ without unrestricted web access). Regional: Brazil A16, Korea 15+, Vietnam 16+. If Apple treats the friends-only feed as not social media, the rating likely drops to 4+ or 9+; we should still answer Yes.

Consistency check: the privacy policy plan says children 13+, Social is 18+. Both match a 13+ rating.

## 5. App Review notes

Paste into App Store Connect > App Review Information > Notes. Keep under 4,000 characters.

> Thank you for reviewing Fuit.
>
> WHAT IT IS
> Fuit is a map and logbook for real art in New York City. Users find a work reported on view, walk to it, and photograph it in the app. Our server compares the photo with the expected work and checks the phone's location against the work's location. A passing capture gets a stamp: "username fuit hic, date, place." The stamp records the capture only; Fuit never claims a work is authentic or who owns it.
>
> SIGN IN
> Sign in with Apple is the only sign-in method. Please use any Apple Account; we request no name or email. After signing in you choose a username.
>
> WHAT YOU CAN TEST FROM ANYWHERE
> 1. Home: daily art-history brief. Tap "Reported on view at ..." to open the work's page.
> 2. Explore: outside NYC the map falls back to Midtown Manhattan so you can browse real works. Tap a pin, open a work.
> 3. Capture tab: outside New York it lists the nearest works with distances. The camera only opens near a work, because capture depends on physical presence.
> 4. Profile: your captures, exhibits and settings (gear icon, top right).
> 5. Social: answer the age question, accept the community terms, and use Find friends. Search the username [REVIEW_USERNAME] to see a followed account with activity.
>
> CAPTURE DEMO
> Because a capture requires standing at a New York venue, we attached a screen recording of a full capture at [VENUE] on [DATE]: open camera, shutter, verifying, stamp, field note. [Link or attachment]
>
> SAFETY AND MODERATION
> Report and block: in the Social tab, tap the "..." on any feed item; on Social > Friends, tap the "..." on any person. Options are Report (with a reason) and Block. Blocking hides both accounts from each other and removes the follow.
> Moderation: every report alerts our moderators by email and is reviewed within 24 hours. Contact: hello@fuit.app.
> Social features are friends only, require approved follows, show activity only by venue and day at least 24 hours after a capture, and are limited to users 18 and over (Declared Age Range on iOS 26 and later).
>
> ACCOUNT DELETION
> Profile > gear icon > Account > Delete account. This deletes the account, captures, photos, field notes and points.
>
> LOCATION AND CAMERA
> Location is foreground only ("While Using"). The map sends an approximate position. Precise location is used only to check a capture and is deleted after 30 days. Photos are taken in the app only and are private to the user.
>
> Contact during review: Salar, hello@fuit.app, [PHONE].

Notes for Salar on the demo path:

| Rank | Option | Effect | Cost |
| --- | --- | --- | --- |
| 1 (recommended) | Reviewer signs in with their own Apple Account; we attach a screen recording of a real capture; a review-support account `[REVIEW_USERNAME]` run by Salar has real captures, an exhibit and activity so the reviewer can follow it and see Social populated | Every screen reachable except a live capture, which the video covers | Salar records one capture at a venue, accepts the reviewer's follow request during review |
| 2 | Also add the review-support account's auth user id to the `verify-capture` secret `TRUSTED_TESTER_IDS` | Lets that account reach verified without an App Attest assertion (simulator or reinstall) | Small. It does **not** waive the geofence or the image match, so it does not let a reviewer in Cupertino capture. Remove after review |
| 3 | A server-side review mode that waives the geofence for one allowlisted account | Live capture anywhere | Changes The Line's integrity rules and needs engineering, security review and a founder decision. Not recommended before Dec 21 |

A dedicated Apple Account with a password in the notes is not practical: new Apple Accounts require two-factor codes the reviewer cannot receive.

Moderation contact: `hello@fuit.app` is the only published address today (Google Workspace). Recommend a `moderation@fuit.app` alias that forwards to Salar and the backup moderator, and showing it in Settings (spec section 7 requires a published contact in Settings; `account.tsx` has none yet).

Gaps found while writing these notes (must be fixed in the build or the notes changed):
- `account.tsx` has Sign out and Delete account only: no privacy policy link, contact, or analytics opt-out (guideline 5.1.1(i) wants the privacy policy reachable in the app).
- No report entry on shared exhibits in the app, although `content_reports.target_kind` allows `exhibit`. Shared exhibits are link-only, so this is low risk; mention if asked.
- Report and block live on feed items and Friends rows; there is no separate other-user profile screen.

## 6. Founder checklist in App Store Connect

In order. Each is Salar's action; agents cannot sign in to App Store Connect.

1. [ ] Accept the latest agreements and confirm the Free Apps agreement is active: [Agreements, Tax, and Banking](https://appstoreconnect.apple.com/agreements)
2. [ ] Create the app record: name, primary language English (U.S.), bundle ID `app.fuit.mobile`, SKU (for example `fuit-ios-1`): [Apps](https://appstoreconnect.apple.com/apps), help: [Add a new app](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app)
3. [ ] EU Digital Services Act trader status. As an individual, declaring as a trader publishes your address and phone in the EU; declaring non-trader may limit EU distribution. Decide, or exclude EU storefronts at launch: [DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements)
4. [ ] App Information: subtitle, categories (Travel, Education), content rights (catalog images are open access; answer that the app has rights to the content it shows): [App information](https://developer.apple.com/help/app-store-connect/reference/app-information)
5. [ ] Age rating questionnaire per section 4: [Set an app age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating)
6. [ ] App Privacy: privacy policy URL `https://fuit.app/privacy`, then the data types in section 3, after F1 and F4 are resolved: [App privacy details](https://developer.apple.com/app-store/app-privacy-details/), [Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)
7. [ ] Confirm `fuit.app/privacy` and `fuit.app/support` are live and match the label (plan in `docs/specs/web-pages.md`)
8. [ ] Pricing: Free, all storefronts or US only at launch: [Set a price](https://developer.apple.com/help/app-store-connect/manage-app-pricing/set-a-price)
9. [ ] Version 1.0 page: promotional text, description, keywords, support URL, marketing URL `https://fuit.app`, copyright `2026 Salar [surname]` (individual account)
10. [ ] Upload six 6.9 inch screenshots and the optional preview: [Screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications), [App preview specifications](https://developer.apple.com/help/app-store-connect/reference/app-preview-specifications)
11. [ ] Upload the production build with EAS (`eas build -p ios --profile production`, then `eas submit`) and answer export compliance (HTTPS only, standard encryption; set `ITSAppUsesNonExemptEncryption` false to skip the prompt): [Export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance)
12. [ ] Check the build has the production App Attest and Declared Age Range entitlements and that the App ID has Sign in with Apple, App Attest and Declared Age Range capabilities: [Certificates, Identifiers and Profiles](https://developer.apple.com/account/resources/identifiers/list)
13. [ ] Set the Supabase function secret `APPLE_TEAM_ID`, and `TRUSTED_TESTER_IDS` only if using option 2 in section 5
14. [ ] App Review Information: sign-in not required for a demo account (Sign in with Apple), notes from section 5 with placeholders filled, contact name, phone and email, attach the capture video
15. [ ] Version release: "Manually release this version" so launch timing stays yours
16. [ ] Submit for review: [Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-for-review)
17. [ ] Watch for review messages daily in [App Store Connect](https://appstoreconnect.apple.com/) and the App Store Connect app. Review times may stretch over Dec 23 to 27

Reference: [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (1.2 user-generated content, 2.3 metadata, 4.8 sign-in, 5.1.1 data collection and deletion).

## Open questions for Salar

1. **Mapbox telemetry (F1):** resolved, turned off in code.
2. **Review demo path:** approve option 1 (capture video plus a review-support account you run), and give the username, venue, and a phone number for the notes. Add that account to `TRUSTED_TESTER_IDS` (option 2)?
3. **Settings gaps:** resolved in PR 31 (analytics opt-out, privacy and guidelines links, contact row on Account).
4. **Age rating answers:** answer Yes to Social media and Shared location (recommended, expected 13+), and confirm museum nudity is rated None?
5. **Store basics:** approve the name "Fuit: Find Real Art in NYC", Travel plus Education, and decide EU trader status (or launch outside the EU first).
