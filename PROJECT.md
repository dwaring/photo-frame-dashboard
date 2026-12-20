# Personal Home HQ

## Current state

Web dashboard prototype based on wesbos/photo-frame-dashboard at 033b5ac,
currently developed and tested on a Mac. The deployment target is an Android
tablet running independently in kiosk mode, without an always-on Mac or home
server. Android kiosk deployment is not yet verified.
Adelaide current weather uses BoM West Terrace / ngayirdapira station 94648
(023000). Open-Meteo supplies the separately labelled hourly/daily forecasts.
Google Calendar has a local read-only OAuth connection and shared-calendar picker;
it is not connected until a client is configured, consent granted, and a calendar selected.
Agents shows only ChatGPT. Live quota windows and token activity use Codex
app-server, with the actual plan returned by the account. A local read-only probe
succeeded and confirmed Plus, which the user confirmed is the correct plan.
The Cloudflare Container/Durable Object adapter is implemented and built.
A separate service sign-in succeeded and also reported Plus. Deployment is blocked
because Cloudflare requires the Workers Paid plan for Containers on this account;
credentials have not been uploaded. Default deployment now omits the optional
ChatGPT Container; use `npm run deploy:chatgpt` for its separate configuration
once account access is available. Hosted verification remains pending. See docs/chatgpt-usage.md.
Coverage of all ChatGPT conversations is not verified. No sample usage is shown.
Chores uses a separate Todoist project with 24 active templates at the final live verification, with duplicate definitions consolidated and intervening household edits preserved. Multiple person labels map one template to independent person lanes; day/timeslot labels define its schedule. Descriptions are ordinary notes with no dashboard metadata. Dated completion history is held privately in hosted R2; local development uses separate ignored history files. Existing completion records were preserved during the redesign on 2026-10-16. Authenticated hosted UI verification remains pending. Other channels still display upstream sample data and are not connected.
Initial channels: Google Calendar, Adelaide weather, shared shopping/groceries,
Spotify, Todoist, photos. Shopping uses a deployed Todoist adapter with Worker secrets configured. A read-only live adapter check returned 3 active items on 2026-10-16. Live adapter checks verified usuals, add, quantity, duplicate prevention, complete, and add-back actions with a temporary item, removed afterwards. Authenticated hosted browser rendering remains to be verified. No sample groceries are displayed.
GitHub owner: dwaring. Fork: https://github.com/dwaring/photo-frame-dashboard
Personal starting branch: personal-dashboard. Main tracks the upstream baseline.

## Deployment scope

An additional iOS kiosk experiment is being initialized in `ios-kiosk/` for an
iPad mini 3 (iPad4,7), iOS 12.5.8, using Objective-C/UIKit/WKWebView. This expands
the original Android deployment scope without changing the hosted dashboard.
On 2026-11-03 Xcode 15.4 (15F31d) successfully built the ARM64 wrapper with
minimum OS 12.0 and SDK 17.5 on this Mac. Xcode 27.2's SDK minimum is 15.0 and
is not used. USB-only SSH, on-device ldid signing and path-specific uicache
registration succeeded. The user verified app launch, bundled test rendering,
JavaScript and touch. Version 0.2 adds kiosk controls and was installed with a
rollback copy; individual controls and runtime data-container behavior still
need device verification. No jailbreak packages, reboot or respring were needed.
Cloudflare-account login stalled after selecting the Cloudflare identity provider.
With explicit user approval, a hostname-specific owner-email/PIN Access app with
a 24-hour session was added; the original Worker-wide protection was retained.
On 2026-11-18, with owner approval, the hostname-specific application's session
was increased to one month and verified by reopening its saved Cloudflare settings.
The owner email-PIN policy inherits the application timeout. Existing sessions
may need a fresh sign-in to receive the longer lifetime. Device pairing for
unattended authentication is not implemented; month-long device behavior remains
to be verified. The Worker-wide application and global session settings were unchanged.
An unauthenticated check using the iPad user-agent returns the email-code form.
The user completed PIN sign-in on the iPad, then reported that the dashboard UI
was broken. A local compatibility build now targets Safari 12 as well as Chrome
106, adds inactive-view visibility and touch-navigation fallbacks, and supplies
missing request/weather APIs and legacy flex spacing. Production build and 12
targeted tests pass. Deployed with user approval on 2026-11-03 as Worker version
70c40624-70d3-4f71-b8e9-8d105c5521bb; unauthenticated requests still receive the
email-code Access form. On-device layout verification is pending.
The standalone syntax-check helper was killed by iOS. A later syntax-only check
inside the running WebView accepted the bundle. On-device diagnostics then
showed the current assets return HTTP 200 to credentialed XHR, but the linked
CSS was not applied and App was absent. An additional build correction sets
same-origin asset tags to use-credentials, as required by Cloudflare Access;
deployed as 46987981-c213-4739-bf4a-14b592d1d916. The next device report confirmed
App present, 614 readable CSS rules and the intended grid/absolute stage layout.
Complete visual confirmation remains pending. See docs/ios-web-compatibility.md.
The subsequent top-left/scroll correction was deployed as
b0d52012-acd8-4554-a988-5baa887613f8 with Home Kiosk 0.4 installed. The user
confirmed the dashboard is top-left and fixed; device geometry verified exact
1024×768 bounds at (0,0) and zero document scroll offsets. Individual widgets
and long-running kiosk behavior remain to be verified.
The wrapper does not upgrade iOS WebKit. See `ios-kiosk/README.md` for build,
installation, maintenance controls, rollback and remaining checks. No web
deployment or repository push was performed.

The tablet must operate without the development machine. Internet access is
required for live shared-service sync; independent operation does not mean
fully offline operation. Prefer a hosted web dashboard with a small authenticated
hosted backend for service credentials, OAuth, and API routes. Cloudflare Workers
is the selected hosting direction, matching the existing Wrangler configuration.
Wrangler authentication is verified. The home-dashboard Worker now serves the
built dashboard and fixed weather API routes using dashboard/wrangler.jsonc.
Cloudflare Access redirects unauthenticated requests to sign-in. Authorized
browser rendering and live weather behavior still require user verification;
kiosk/browser setup is pending. Todoist is deployed and configured; hosted Google Calendar OAuth and event routes are implemented; hosted connection and verification are pending.

Current local Vite routes and Mac-side credential storage are development
infrastructure, not a completed Android deployment. Calendar OAuth still needs a deployment-compatible backend. The BoM and
Open-Meteo routes have been ported to the Worker; hosted upstream success
has not yet been verified through an authenticated session. Do not put service secrets in the
tablet's browser configuration or expose private data through public endpoints.
Plan cached display with last-synced/stale status; offline editing and conflict
handling are not implemented.

Todoist is the selected single source for groceries, recurring chores, and home
projects. Trello is being superseded; its existing home board must be retained
until migration is verified. The separate Trello groceries board was prepared
but never connected to the dashboard. Woolies, ALDI, and Amazon are the shopping
stores. The Shopping project has been identified. A hosted Todoist API adapter supports read sync, add, complete, quantity, and add-back actions. A separate Shopping usuals project supplies reusable quick-add tiles; the original shopping layout and store/category controls are restored. Worker secrets are installed and a live read succeeded; live adapter mutations have also passed; authenticated hosted UI verification remains pending. Trello migration is not verified. See docs/todoist.md.
Apple Notes/Reminders via a Mac helper does not meet the independent-tablet
requirement.

## Local development

Use Node 22.12+ or a current supported LTS. In dashboard/ run `npm ci`, then
`npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`.
Open http://127.0.0.1:5173/. Run `npm run build` before committing changes.
Todoist also works locally using the ignored server-only `.private/todoist-token`
and `.private/todoist.json` files; local edits update the live Todoist projects.
See docs/todoist.md.

Copy dashboard/config/example.json to dashboard/config/local.json for local
display preferences. Keys in peopleNames are the existing demo person IDs
darren, nadine, harvey, frankie. Other channel entries record configuration intent only; enabled flags do not
yet connect those services. Weather is fixed to Adelaide (Australia/Adelaide),
refreshes every 10 minutes, and uses a browser cache with explicit stale/error
labels. No weather API key is required. Browser time uses the device timezone
(the Mac during development); verify the tablet's timezone during kiosk setup.

Never put passwords, OAuth secrets, tokens, or private calendar URLs in browser
config. Anything imported by Vite is delivered to the browser, even when ignored
by Git. Imported photos for local display are copied into ignored `.private/photos/`
using `npm run photos:sync-local` in dashboard/. Local API routes serve these
copies; they are excluded from builds. Never place private photos in public assets.

## Implementation roadmap

1. Local OAuth callbacks and ignored server credential storage implemented for Google Calendar.
2. Google Calendar: read-only connection, calendar selection, timed/all-day events,
   recurring expansion, and sync/stale status implemented. Complete local Google setup
   using docs/google-calendar.md and verify against the household calendar.
3. Weather: BoM measured observations via fixed /api/weather/observations route
   in the local Vite dev/preview server; separately labelled Open-Meteo forecasts.
   The hosted Worker also implements these fixed routes. Restart the local server
   after changing Vite configuration. No model fallback for station observations.
4. Todoist: configure shared groceries, chores, and home projects; migrate and
   verify existing Trello tasks before retiring their source. Configure Worker secrets and verify the implemented hosted
   read sync and add/complete actions. Define store, quantity,
   notes, categories, and recurring-task mappings. Distinguish demo, configured,
   connected, and stale states.
5. Spotify: connect account and show playback; add playback controls only after
   account/device capabilities are confirmed.
6. Photos: hosted Google Photos Picker manual import implemented with private R2
   storage. Hosted Google OAuth, selection and import succeeded; user verified photos
   display. Import controls are available at /api/google-photos/setup.
   This is a snapshot import, not album sync. See docs/google-photos.md.
7. Configure Cloudflare Workers hosting and authentication; move required local backend functions to
   the hosted environment. Add persistent storage and backup/restore where
   needed. Verify Android kiosk startup after reboot, touch layout, session
   persistence, reconnect behavior, and cached display during outages.

## Upstream maintenance

Keep upstream pointing to wesbos/photo-frame-dashboard and origin to your fork.
Work on feature branches. Fetch upstream and review dashboard changes before
merging; device flashing scripts are outside this project's scope.

## Pending decisions

Calendar selections; Todoist projects and Trello migration; photo source; household names; whether
Spotify is for now-playing or playback control; shared shopping field
mapping; hosted authentication; Android kiosk/browser setup and offline policy.
Access-protected dashboard, weather, and Todoist routes are deployed; hosted calendar implementation is ready; Google callback configuration and account consent remain pending.
An always-on Mac/home server is not a deployment option.

## Household quiet hours

From 22:30 inclusive to 06:00 exclusive in Australia/Adelaide, the dashboard
applies a black overlay: 45% opacity during interaction and 75% in the ambient
photo screensaver. It updates every 15 seconds and on return to the app. This
softens text and photos without changing iPad hardware brightness or OS power
settings. Boundary and daylight-saving timezone tests pass; device appearance
remains to be verified.


## Family Credits

The Family Credits Supabase foundation migration `20261219222100` was applied
with owner approval on 2026-12-20 (Australia/Adelaide). It creates four empty
household/member/account/ledger tables with scoped read policies and no browser
write grants. Hosted catalogue checks and anonymous GET denial checks passed;
security advisors returned no warnings/errors at the warning threshold.
No family data or credits were seeded. Embedded Postgres foundation tests and
the dashboard production build passed before deployment. Parent/child sign-in,
onboarding, parent PIN, authorised write APIs, responsibilities, job approvals,
reservations and gaming sessions are not yet implemented. This is a deployed
database foundation, not a working Family Credits application. Todoist remains
separate. See docs/family-credits-foundation.md and docs/family-credits-setup.md.


Family Credits workflow/UI development (2026-12-20): a React/TypeScript Credits
screen is prepared inside the existing dashboard menu and iPad kiosk shell.
Children use profile buttons with no sign-in; parents connect the shared device
once, then unlock parent controls by server-verified six-digit PIN. Workflow
migration `20261219224839` and the minimal Auth config changes are prepared and
dry-run reviewed but not applied. No web deployment has been made. Type/lint,
domain/database tests, the 22 existing dashboard regressions and production build
pass on Node 24 LTS. Headless browser testing requires an explicit exception to
the repository automation rule; physical iPad verification remains pending.
This is an MVP slice; Family Play, notifications/reports, broader configurability
and other remaining scope are documented in dashboard/family-credits/README.md.


On the owner's “apply this and continue” instruction, workflow migration
`20261219224839` and the two declared shared-device Auth settings were applied.
Hosted catalogue checks confirm RLS/no browser writes/private-table isolation;
unauthenticated snapshot HTTP requests return 401. A real temporary unpaired device
identity saw no family rows, could not award credits, and was signed out/deleted.
The advisor reports four warnings for intentionally paired-device-capable read
policies, no errors; unpaired access denial was verified through the actual API.
No family profiles, PINs or credits were seeded. The local UI now starts with
“Create parent access” and explicitly distinguishes this from the Supabase project
login. Parent account confirmation, onboarding, PIN entry and device pairing need
owner interaction. The new web build has not been published to the hosted iPad
application. See docs/family-credits-workflows.md for verification and limits.


The shared-parent setup update `20261219232935` is also applied: one Family
Credits setup/recovery login may be shared through Apple Passwords, while Darren
and Nadine have distinct server-verified PINs for individually attributed actions.
Only the authenticated setup account can configure parent PINs; PIN-unlocked
kiosk sessions cannot change them. Local tests, type/lint and the build pass.
The updated web UI remains local until the next reviewed web deployment.

Agreed Chores/Credits direction: Chores remains the single checklist with existing
person lanes, timeslots and dated completions. Credits supplies parent approvals,
ledger, rewards and gaming; its duplicate daily checklist is to be removed only
when it consumes the same authoritative completions. Keep Todoist definitions and
existing completion history. Parent-selected pre-gaming responsibilities must not
automatically include evening tasks. The UI consolidation is implemented locally; the shared Chores-to-credit approval connection is not yet implemented.
The local Credits child-profile dropdown has been replaced with large segmented
buttons (selected state and accessible pressed state); type/lint/build checks pass.


Credits UI alignment now removes its duplicate responsibilities checklist, task
creation option and routine completion counts. It links directly to the existing
Chores view through an origin/source-checked iframe message, while keeping optional
extra jobs, rewards, gaming and history in Credits. No Todoist definitions,
checkmarks or credit records were changed. The parent UI explicitly marks the
Chores-to-credit approval connection as pending; gaming requests still require a
server-recorded daily approval. The parent home now prominently links to “Set up
kids’ access”; Settings explains saving parent PINs then connecting this dashboard.
Children do not sign in: a paired device retains background access and opens the
profile chooser. Type/lint, five domain tests, navigation tests and production
build pass. UI changes are local, not a new hosted web deployment.

Credits styling now reuses css/tokens.css (paper/ink, typefaces and shape tokens)
and the dashboard person palette, extracted unchanged from js/data.js into shared
js/people-theme.js. Root data.js and Credits both consume that palette. Display
preferences are loaded once through js/display-config.js; configured name aliases
resolve to their existing person colours for presentation only. Harvey stays green,
Frankie amber, Darren blue and Nadine magenta; profile order does not choose colours.
Credits uses person-coloured profile toggles/header bands, Archivo/Instrument Serif,
cream cards and black controls with horizontal section navigation inside the main
rail. Eight Credits unit checks, 22 dashboard regressions, type/lint and the build
pass. No new hosted deployment or browser/device visual verification was performed.


The Chores credit connector is implemented locally (migration `20261220001001`,
not applied yet). Todoist remains the editor; the existing dated history stays
in R2/local storage. A service-only Worker adapter reads current checkmarks, and
Supabase validates parent-selected per-child/task/timeslot requirements, records
parent approval, awards at most once per Adelaide day and updates eligibility.
The parent UI supports one-time mapping/selection and reasoned not-needed decisions.
Client-supplied completion/source/caller data cannot award credits. Configuration
versions, household locks and immutable approval records protect retries and caps.
Local and hosted history are explicitly labelled and cannot silently substitute
for one another. The owner saved the server key in an ignored server-only file;
it is not in browser configuration. Database and Worker dry runs are prepared;
no new migration, secret upload or web deployment has been applied. See
docs/chores-credit-approval.md for review and remaining verification boundaries.


With owner authorization, Chores connector migrations `20261220001001` and
`20261220004144` are now applied to the hosted Supabase project. The compatibility
follow-up recognises existing named checkmarks without optional attribution
metadata. All database suites pass. Secret upload and web publishing await a
renewed Cloudflare CLI login; the previous callback expired. No household
requirements, approvals or credits are seeded by these migrations.


Fixed local required-chore saves: the Vite Todoist middleware now forwards the
request Content-Type to the shared connector, which previously rejected local
JSON POSTs with 415. A regression traverses the actual middleware and connector;
database tests confirm selections survive reloads and later edits. Save failures
are visible beside the button, stale success messages clear on edits, and retry
is available after a failure. Type/lint and dashboard build pass. No household
selections or credits were changed by verification.


Children’s Credits UI pass (ages 6 and 8): compact child-only headings, spacing
and navigation; clear credit balance; two-step Chores/parent-check guidance with
progress and an optional required-chore list. Gaming uses labelled tap choices,
visible costs, familiar am/pm times and an explicit route back to chore review.
The selected duration’s cost now controls the insufficient-credit disabled state.
Pending job/reward/play messages use “waiting for a grown-up”; older inactive play
sessions are omitted from the child gaming view and reward history is collapsible.
Child action confirmations are shortened. Existing person colours, outlined green
help buttons, yellow earning badges and parent approval/security rules remain.
Typecheck, lint, 11 unit checks, whitespace check and build pass; the server key
is absent from built assets. Physical tablet visual/interaction review remains
manual; no browser automation or hosted publication was performed for this pass.


On the owner’s “let’s upload the app” instruction, the complete dashboard and
Credits connector were published to the existing protected Worker as version
`ec5b532a-ed3f-4cb2-91d2-fb714ad16a4b`. The three Supabase connector settings
were uploaded through stdin; the built browser scan confirms the server key is
absent. Hosted Auth site/redirect URLs now point at the existing dashboard’s
`/family-credits/`; nine undeclared remote properties were preserved. Database
workflow/connector checks, 17 adapter tests and 22 dashboard regressions pass.
The iPad is detected over USB, but no native code changed and no USB reinstall
was needed: existing Home Kiosk 0.4 loads the hosted web update. Parent login/
pairing in the iPad’s own WebView, explicit switch from local to hosted Chores
history and on-device layout/numeric-keyboard verification remain owner actions.
No family requirements, credit awards or Chores history were modified by deploy.


Credits scrolling correction (2026-12-20): after the owner reported that Credits
could not scroll on the iPad, the iframe now enables scrolling explicitly and
its React root is a viewport-bounded overflow scroll layer with legacy WebKit
touch momentum. The outer kiosk remains locked; Credits no longer relies on
the iframe document’s native scrolling. Tab changes reset this scroll layer.
Typecheck, lint, kiosk navigation regression, build and browser secret scan pass.
Published as Worker `48268ee1-c5c6-4e29-8fb4-9468824d77c4`. Real iPad
touch/keyboard scrolling remains to be confirmed after a Home Kiosk reload.


The owner’s iPad photos exposed missing flex gaps across the newer Credits UI.
iOS 12 fallbacks now explicitly separate card content, button/heading icons,
credit totals, choice buttons, parent settings and reward statuses. The old
iPad uses two catalogue columns (one on narrow screens). Gaming choices use
ordinary labelled groups instead of fieldsets, inside a bounded top-aligned
grid, and the chore instruction is shorter to reduce row height. Matching
credit/chores card heights and the independent touch scroll layer are retained.
Type/lint, four legacy API/asset regressions, build and secret scan pass.
Published as Worker `0b4bf014-3e9a-43c3-b1c8-8d70fbfa4371`; physical iPad
spacing still needs the owner’s post-reload visual confirmation.
