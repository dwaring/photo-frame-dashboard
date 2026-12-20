# Chores → daily credit approval

Implemented and tested. Migrations `20261220001001` and `20261220004144` are
applied to the hosted Supabase project with owner authorization. Worker secrets and web publication are deployed as version
`ec5b532a-ed3f-4cb2-91d2-fb714ad16a4b` to the existing protected dashboard. The second
migration preserves legacy named checkmarks that lack optional attribution metadata.

## Household flow

1. In parent mode, open Settings → **Required chores before gaming**.
2. Match each child to their existing Todoist Chores profile. Select the specific
   chores and timeslots required before gaming. Existing Todoist weekdays still
   apply. Evening chores may remain unselected, so they do not block afternoon play.
3. Children tick their responsibilities in the existing Chores screen, once.
4. In Credits → Today or Parents, the selected child's current required records
   appear for review. Parents can mark a responsibility not needed today only by
   entering a reason. This decision does not alter the original Chores checkmark.
5. **Approve required chores** checks fresh source records on the server, saves an
   immutable approval and awards the configured daily credit at most once.
6. Credits reloads the server's daily approval list. Gaming eligibility now passes
   the responsibility check; balance, permitted days/windows, breaks, daily limits,
   restrictions and parent session approval still apply.

At a bank or daily earning cap, the award can be zero while the daily approval
still grants responsibility eligibility. A retry or another parent's approval
never awards again. Reopening a chore later does not silently remove earned
credits or revoke a recorded parent approval; parents can pause gaming separately.
Changes to the required list do not rewrite past approvals or award another daily
credit. A removed, unassigned or rescheduled required task blocks new approval until
a parent reviews the configuration. Days when no selected chores are scheduled
still need explicit parent approval.

## Todoist stays useful

Todoist remains the chore-definition editor. Existing person/day/timeslot labels,
ordinary notes and active task IDs are preserved. The connector reads definitions
and dated checkmarks through the existing Chores adapter. It never edits a Todoist
task, closes a template, writes a checkmark, migrates history or modifies notes.
The existing private history store remains intact. Only today's observations are
submitted to Supabase for the approval record.

“Anyone” chores are not automatically counted as required personal responsibilities
or credit jobs. Optional extra-credit jobs stay explicitly offered and approved
in Credits.

## Local versus hosted checkmarks

The project already has separate local-development and hosted R2 histories.
Both views label the source, and the bridge binds the household to the explicitly
selected environment/project. A parent must acknowledge changing that source.
The deployed tablet should use **hosted household** history. Local test checkmarks
must not be mistaken for the deployed tablet's records. The daily award is unique
across both sources, so changing environments cannot earn it twice.

## Security and atomicity

The Worker requires Cloudflare Access, a same-origin request and a valid Supabase
user token. It verifies the user with Supabase Auth, then resolves the current
profile, device revocation and PIN expiry in the database before source access.
Both configuration and approval require a parent. The server fetches source data;
client-supplied completion counts, caller IDs and source snapshots are ignored.

The dedicated bridge RPC is executable by `service_role` only. Its private code
revalidates the caller and household and serialises changes on the household row.
Configuration versions prevent approving an outdated required list. Ledger limits,
unique daily awards and immutable approval records protect retries and concurrent
parent actions. The regular browser snapshot gets a scoped daily approval ID list,
so gaming does not depend on a truncated recent-activity feed.

The ignored `.private/family-credits-service-key` is read by the local server only.
The hosted key belongs in a Worker secret, never a `VITE_` variable or browser
config. URL and publishable key are passed separately. Built browser assets are
scanned for the actual server key without printing it.

## Deployment status — applied and published

- Applied `20261220001001_todoist_chore_credit_approval.sql` and the tested
  `20261220004144_preserve_named_chore_checkmarks.sql` compatibility follow-up,
  with vault updates skipped. Four private tables and checked functions implement
  the bridge; profile resolution retains its permission model.
- Set the existing `home-dashboard` Worker's `SUPABASE_URL`,
  `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` connection settings. A prepared
  script sends them through Wrangler's standard input; values are not printed.
- Publish the combined dashboard build and connector to the existing Worker.
  Keep the existing Cloudflare Access policy, Todoist secrets and R2 binding.

No family configuration, approval or award is seeded by deployment. A parent must
make the one-time required-chore selection in the hosted UI after publishing.

Both database dry runs matched the intended migrations, with no seed files
or custom roles; both migrations were subsequently applied. The Worker dry run compiles successfully and retains the
existing PHOTOS R2 and ASSETS bindings. No new bucket, paid service, physical-device
change or separate iPad application is introduced.

## Validation

From `dashboard/`, on Node 24 LTS:

```sh
npm run credits:typecheck
npm run credits:lint
npm run credits:test
npm run credits:test:db
npm run credits:test:chores
node --test tests/*.test.js
npm run build
node scripts/check-browser-server-key.mjs
```

Tests cover actual migration execution in embedded Postgres, source assignment,
permissions, PIN-attributed approval, expiry, cross-household isolation, stale
configuration/day/source rejection, missing/uncompleted chores, reasoned exemptions,
duplicate awards, bank/earning caps and immediate eligibility. Server tests verify
origin/Access/token checks, server-derived source/caller data, source failure and
no secret values in responses. Existing Chores and dashboard regressions pass.

Embedded tests do not exercise true multi-connection database concurrency. The
household lock and constraints implement that protection; a hosted concurrency
check remains desirable before production readiness. Headless/browser and physical
iOS visual tests are not claimed: browser automation still needs an explicit
exception to AGENTS.md. No household records are mutated by these tests.


Deployment verified on 2026-12-20: Worker upload succeeded, the existing R2 and
ASSETS bindings remain, and the build scan found no server key in browser assets.
The exact hosted `/family-credits/` Auth redirect and site URL are applied; nine
undeclared remote settings were retained. No native wrapper update is needed for
this web release. Authenticated iPad rendering, PIN keyboard and hosted-source
configuration/approval remain manual device checks. Local and hosted Chores
checkmarks remain separate; a parent must explicitly select the hosted source
before using it for new tablet approvals.
