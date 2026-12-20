# Family Credits

A React/TypeScript screen inside Home HQ, not a separate iPad application.
Open the existing dashboard and tap **Credits**. The native iPad wrapper and
hosted dashboard address stay the same. A separate HTML entry keeps the React
UI and Tailwind styles isolated from existing dashboard views.

## Current delivery status

The foundation and workflow migrations and shared-device Auth configuration
are deployed with owner approval. The web UI and Chores connector are published on the existing protected dashboard
(Worker version `ec5b532a-ed3f-4cb2-91d2-fb714ad16a4b`). This is a substantial MVP slice,
not completion of every requirement in the original specification.

No family records, accounts, PINs, console allocations or credits have been
created by this implementation. Browser test data is synthetic. The normal UI
never falls back to demo balances or tasks when an integration is unavailable.

## How the family uses it

1. A parent creates Family Credits parent access once for initial setup, creates the household, reviews the
   defaults, optionally grants welcome credits, and sets their own six-digit PIN.
2. The parent connects the shared dashboard. Parent account credentials are
   removed from the device; it receives a separate background device identity.
3. Children open **Credits** and tap their name. They need **no account, email,
   password or PIN**. Profile switching does not display sibling balances together.
4. Parent controls require a parent name and PIN. The database verifies the PIN
   and grants five minutes of parent access. Returning to a child profile or
   locking parent mode removes that access on the server.
5. Darren and Nadine can share one setup/recovery login through Apple Passwords.
   In parent settings, choose each parent and save a different PIN for each.
   Separate parent accounts remain optional. Normal approvals use the identity
   of the parent who unlocked with their PIN.

The paired device is trusted for child actions for this household. Tapping a
child's name identifies whose checklist is being used; it is not proof of which
child physically touched the shared screen. Parent approval remains the boundary
for awards, redemption and gaming. Only the authenticated parent setup account can change household parent PINs or
issue a new dashboard connection code. PIN recovery therefore requires parent
account sign-in on a parent-controlled device.

## Chores alignment — current UI

The existing Todoist Chores screen is now the only visible everyday checklist.
Credits links to it and no longer shows the separately seeded responsibilities,
legacy completion counts, responsibility creation or legacy daily approval button.
Legacy database records remain intact. Extra credit jobs are explicitly optional;
“Anyone” chores do not automatically earn credits.

The Chores-to-credit approval connector is now implemented locally and tested,
and its database migrations are applied. Worker secrets and web publication are deployed with owner authorization. It reads
existing Chores records, lets a parent choose pre-gaming requirements and approve
the day, awards once, and updates the server's daily eligibility list. See
`docs/chores-credit-approval.md` for the exact deployment review. Existing history
and credit records are preserved; this is a connector, not a Todoist migration.

For kids’ access, sign in as a parent, select **Set up kids’ access**, save the
parent PINs and choose **Connect dashboard & open kids’ profiles**. This signs
out the setup account and pairs a separate background device identity. Afterwards,
opening Credits shows profile buttons without an adult account signed in. Signing
out before completing that connection instead returns to parent setup.

## Implemented workflows

- Parent email/password setup, confirmation and password recovery UI.
- Household onboarding with the specified 13 responsibilities, 27 optional jobs,
  five non-gaming rewards and PlayStation 5. New consoles are parent-configured;
  the Switch surprise is not seeded in the child UI.
- Dated responsibilities, child submissions, parent not-applicable actions and
  once-per-day approval. Daily eligibility is separate from earning: if a bank
  or earning cap prevents the daily award, parent approval still unlocks eligibility.
- Job request/start/submission/approval/decline, supervised-job labels, stored
  award values and repeat-frequency checks. Larger and custom jobs need start approval.
- Reward requests, parental approval and atomic credit debits.
- Solo and parent-arranged shared gaming requests, approval reservations,
  single charging at start, cancellation releases, persisted end timestamps,
  parent completion, combined platform limits and minimum breaks.
- Parent pauses preserve credits. Settings cover bank/earning/bonus caps,
  daily rewards, gaming limits, break duration, windows and gaming-free weekdays.
- Manual exceptional-day types, bonus awards with reasons, catalogue additions,
  job archiving, invitation management and paired-dashboard revocation.
- An activity/audit trail and per-child recent credit history.
- Twenty-second cross-device refresh plus refresh on focus/reconnect, with
  last-sync time and visible errors. Writes are online only.
- PWA manifest and static-only service worker for modern supported browsers.
  No API responses, PINs or family records enter its cache. The existing iOS 12
  wrapper is not assumed to support service workers.

Console time must be granted manually in official controls. Shared console time
is the session duration once, while each participant pays separately. Ending a
session early currently retains its full allocation and does not refund credits;
the button explicitly says so.

## Security and data model

All writes use an invoker API wrapper calling a private, identity-checked function.
Private server code resolves either a parent account or an approved paired device.
Every household mutation takes a household row lock; account locks and constraints
protect the ledger. Critical decisions never depend on browser profile state or
user-editable JWT metadata. New workflow tables have RLS and no direct browser grants.

Parent PINs use the established pgcrypto bcrypt implementation and live in a
private table with no client grants. Five failed attempts lock that parent's PIN
for five minutes across devices. Failure counters commit even when a PIN is wrong.
Expired parent grants and revoked devices cannot obtain parent access; unpaired
devices cannot obtain household snapshots. Connection codes are random, single-use and valid for ten minutes.
The publishable key is the only application key delivered to the browser.

## Development and verification

Use Node 24 LTS. The repository launcher prefers the installed Node 24 path.
From `dashboard/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open http://127.0.0.1:5173/#family-credits or use `Start Dashboard.command` and
select Credits. Direct component review is at `/family-credits/`.

```sh
npm run credits:typecheck
npm run credits:lint
npm run credits:test
npm run credits:test:db
npm run build
```

Database tests execute the actual migrations in embedded Postgres, including
pgcrypto, synthetic Auth identities, permissions, PIN failures/expiry, device
pairing, ledger caps, duplicate approvals, rewards, shared gaming, cross-platform
breaks, gaming-free days, windows and reservations. They do not simulate true
multi-connection concurrency or replace hosted Auth/advisor verification.

Headless Playwright tests are prepared for mobile and iPad-sized layouts and
menu/iframe navigation, with fully mocked service responses. Running them needs
an explicit exception to this repository's browser-automation rule. iPad-sized
Chromium is a layout check, not verification of iOS 12 WebKit or the physical iPad.

## Still to implement or verify

Full catalogue editing/reordering/assignment and applicability rules; secure
recovery after a shared device loses its background identity; realtime subscriptions;
Family Play; early-session refund decisions; richer calendar windows; internal
parent restriction notes/overrides; notification inbox/push; reporting, exports and
weekly reviews; complete rule configurability (the initial credit unit remains
15 minutes and at least two gaming-free weekdays are required). Child-arranged
shared sessions currently need parental assistance. Rewards do not yet have
frequency or child-eligibility filters. Full authenticated hosted/browser/device
acceptance testing and real simultaneous-parent database tests remain required.

See `docs/family-credits-workflows.md` for the exact pending deployment review.

## Shared visual theme

Credits imports the existing dashboard tokens from `css/tokens.css` and the same
Archivo/Instrument Serif font stylesheet as the shell. Person colours now live in
`js/people-theme.js`, shared by the original `js/data.js` and Credits. Existing
colours are preserved exactly; colours never depend on profile array order.
`js/display-config.js` provides the existing configured display-name aliases.
Name matching is for presentation only; Supabase member IDs still control data
and permissions. Unknown names receive the neutral family theme.
