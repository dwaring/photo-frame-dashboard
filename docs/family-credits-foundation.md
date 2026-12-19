# Family Credits: first database change

Applied to the linked hosted Supabase project with owner approval on 20 December
2026 (Australia/Adelaide). Migration: `20261219222100_family_credits_foundation.sql`.

## What this adds

Four empty tables, prefixed `fc_` to keep them separate from other applications:

- Households: Adelaide timezone and initial bank, daily earning and bonus caps.
- Members: parent/child roles, household membership and optional authenticated user links.
- Accounts: each child's current credit balance.
- Ledger: dated credit movements with reasons, authorising parents and retry keys.

No household names, children's records, accounts or introductory credits are seeded.
Existing dashboard and Todoist records are untouched.

Parents can read their own household. A child linked to an authenticated identity
can read only their own profile, account and credit history. Unauthenticated
visitors cannot read any of these tables. Browser clients cannot insert, update
or delete any records, including their own membership or balance.

Internal ledger triggers serialise updates to each child's account. They prevent
negative balances, exceeding the bank and daily earning caps, duplicate daily
awards and retry keys. Updating, deleting and truncating the ledger is blocked;
corrections require new transactions. Database administrators remain trusted and
can alter database objects; immutability protects application operations.

## Assumptions and deliberate boundaries

- One authenticated identity is linked to at most one member for this initial household.
- Only active child members have credit accounts. Only active household parents
  can be recorded as authorising credit movements.
- Positive corrections count towards daily earnings; debits do not reset earnings.
  Introductory credits bypass the earning cap but obey the bank cap.
- Bonus credits are capped at one per day initially; this is a proposed default.
- Retry keys belong to business operations. A later job-approval migration will
  enforce one award per submission independently of a client retry key.
- Local dates and timestamps are assigned by the database, not the browser.
- This is a foundation, not a complete credit spending API. Reservation accounting,
  session workflows and concurrent job-approval tests belong to later migrations.
- No parent PIN, onboarding or invitations are implemented here. Shared devices
  must never use a parent credential behind a child-only screen. Child access
  and parent unlock will need server-authorised sessions before release.
- No authenticated write RPC is exposed yet. Ledger triggers are guardrails for
  later checked APIs, not a reason to grant direct ledger or balance writes.
- No Auth configuration, Realtime publications, Storage or Edge Functions change.

## Verification and release

Run from `dashboard/`:

```sh
node tests/family-credits/foundation.test.js
npm run build
```

Tests use embedded Postgres in memory, synthetic users and roles, and the actual
migration SQL. No hosted records or secrets are accessed. They cover application
read/write permissions, household isolation, ledger rollback and caps, immutable
history and Adelaide midnight dates around daylight saving.

These tests do not replace hosted Supabase RLS/advisor checks, multi-connection
concurrency tests or browser acceptance tests. Those are required before release.

Before applying: inspect existing hosted table names using a read-only schema
query, check remote migration history, preview the migration, then obtain owner
approval. Apply only this migration; do not push generated Auth config or deploy
unrelated functions. Check policies and anonymous access on the hosted project
immediately afterwards. Do not use an automatic destructive rollback after live
credit records exist; make a reviewed forward migration.

Validation: the migration and all assertions passed in embedded Postgres.
Run the test file directly: this machine’s isolated `node --test` worker stalled
with the WASM database, while the direct Node test runner completed normally.
The production dashboard build and whitespace checks also passed.

### Hosted preflight commands (CLI 3.7)

```sh
npx supabase db query --remote --read-only --file supabase/checks/foundation-preflight.sql
npx supabase migration list --remote
npx supabase db push --remote --dry-run --skip-vault
```

Run from `dashboard/`. The catalogue check lists objects, not family records.
The dry run only lists pending migrations; it does not validate all SQL against
the hosted database. `--skip-vault` keeps vault configuration outside this change.
Hosted catalogue check: no tables were found in `public`, `family_private` or
`supabase_migrations`. Migration history reports only the local foundation
migration (`20261219222100`), with no applied remote migrations. The dry-run
preview succeeded and lists exactly `20261219222100_family_credits_foundation.sql`,
with no seeds or roles. This preview was followed by the owner-approved deployment. The CLI 3 local configuration was updated from
`[inbucket]` to `[local_smtp]`; no hosted configuration was pushed.


## Hosted verification after deployment

The approved push applied exactly the foundation migration, with no seeds or
custom roles and vault updates skipped. Hosted catalogue verification confirmed:

- Migration history records version `20261219222100`.
- All four tables have row-level security enabled.
- Anonymous roles have no table SELECT privilege.
- Authenticated roles have SELECT only, with household/member-scoped policies;
  direct INSERT, UPDATE and DELETE privileges are absent.
- Internal permission helpers have a fixed empty search path and cannot be
  executed by anonymous roles. Ledger trigger functions cannot be called by
  authenticated roles directly.
- Both ledger triggers are enabled.
- Supabase security advisors returned no warnings or errors at the requested
  warning threshold.

A separate application-client GET check returned permission denied (`42501`)
for anonymous reads of all four tables. HEAD-only checks were insufficient to
verify row access and were replaced with actual GET requests. No record
contents were logged.

Repeat catalogue verification with:

```sh
npx supabase db query --remote --read-only --file supabase/checks/foundation-verify.sql
npx supabase db advisors --remote --type security --level warn --fail-on error
```

No parent or child accounts, household records or credits were created. Real
parent/child sign-in and cross-device workflows are still unimplemented and
unverified. Next: prepare onboarding and authenticated write operations for
review, followed by responsibilities and parent approvals.
