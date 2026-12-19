# Family Credits workflow deployment review

The foundation and workflow migrations are now applied to hosted Supabase with
owner approval. The shared-device Auth settings are applied. The web UI remains
a local build and has not been published to the hosted iPad dashboard. This review reflects the correction that children must
not sign in: the shared iPad is connected once by a parent, children tap their
profile, and parent controls require a server-verified PIN.

## Proposed hosted changes

1. Apply `20261219224839_family_credits_workflows.sql`. It extends household
   settings and adds reserved balances, 12 workflow tables and four private
   access tables. It adds the checked action/snapshot API, shared-device identity
   resolution, PIN verification/lockout, ledger-backed approvals, rewards and
   gaming reservations. pgcrypto is enabled if necessary. No household data,
   child accounts, PINs or credits are seeded, and no Todoist data is modified.
2. Apply only the two explicitly declared Auth configuration settings in
   `dashboard/supabase/config.toml`: enable anonymous background device identities
   and allow parent confirmation/recovery redirects to the exact local review
   URLs on ports 5173 and 5190. An unpaired background identity has no family
   access. Children never enter an email or password. Existing hosted email
   confirmation, MFA, rate limits and other undeclared settings remain managed
   by the hosted project.
3. Web publishing is a separate step after verification. Add the existing
   dashboard's exact HTTPS `/family-credits/` URL to the Auth redirect allow-list
   before production onboarding. Do not publish a separate iPad application.
   The existing dashboard build adds a **Credits** menu item and embeds the new
   screen inside the same kiosk shell.

## Preview results

The migration dry run lists exactly the workflow migration, no seed files and
no custom roles. Configuration diff reports two declared updates (above); ten
other hosted settings appear as `remote_only` and must not be overwritten.
The concise CLI 3 config intentionally declares no unrelated settings.

Neither preview applies hosted changes. Owner approval is still required.

## Verification completed locally

- TypeScript checking and Family Credits linting pass.
- Four Vitest domain checks pass.
- The foundation, workflow and kiosk-view database/unit suites pass. Workflow
  tests exercise real Postgres functions and pgcrypto with synthetic data.
- All 22 existing dashboard regression tests pass on Node 24 LTS.
- The combined dashboard and Credits production build passes, preserving the
  Safari 12 syntax target and credentialed assets required by Cloudflare Access.
- Patched stable dependencies are pinned; the final installation reported zero
  audit findings. The repository launcher now prefers Node 24 LTS.

Headless Playwright tests are written but have **not run**. Automatic approval
review blocked them under `AGENTS.md`'s browser-automation rule; a one-time user
exception was requested. They now test a child choosing a profile without sign-in
and Credits opening within the dashboard menu, with mocked Supabase responses.
Actual iOS 12 WebKit/device verification remains separate from these layout tests.
True multi-connection simultaneous-parent SQL tests are not yet performed;
embedded Postgres verifies behaviour serially, including retries and rollbacks.

## After approval

Apply the one workflow migration with vault changes skipped, then push only the
reviewed declared Auth settings. Verify hosted function grants and RLS, run the
security advisor, verify anonymous HTTP reads are denied, and confirm unpaired
background identities cannot see family data. Do not create test family records
on the hosted project without a reviewed cleanup plan. Verify real parent setup,
one-time pairing, child profile switching, PIN lockout/expiry and console workflows
before calling the application production-ready.

The feature README lists remaining scope, including Family Play, reporting,
notifications, richer task assignment/schedules, refunds and realtime subscriptions.
The current UI labels its twenty-second synchronisation honestly.


## Applied and verified, 20 December 2026 (Adelaide)

Owner instruction: “apply this and continue”. Applied the single workflow migration
with vault updates skipped. Pushed only background-device sign-in and exact local
parent redirect URLs (127.0.0.1 ports 5173/5190 and localhost port 5173). The ten
undeclared remote settings were preserved; a repeat diff reports zero declared
updates outstanding.

Hosted catalogue checks confirm the migration record, RLS on every `fc_` table,
zero direct browser writes, zero private-table browser grants, and no unauthenticated
execute grant on the action/snapshot APIs. An unauthenticated snapshot HTTP request
returns 401.

A real, temporary anonymous device identity received `needs_pair: true`, could
read no rows from any foundation table and could not execute a credit operation.
It was signed out and removed; cleanup was verified. No household or child
records were created. The smoke-test script is explicit opt-in and uses the
publishable key only, with CLI-assisted cleanup guarded against deleting a linked
household/device identity. Read-only Management API simulation could not assume
the `authenticated` role or execute the protected RPC, so it was superseded by the
actual device-identity HTTP test instead of changing permissions for the test.

The security advisor reports no errors and four `auth_allow_anonymous_sign_ins`
warnings for the foundation read policies. Those policies intentionally support
parent-paired background device identities through the checked private member
resolver; they do not grant universal access to anonymous users. The real unpaired
device checks above verified that boundary. PIN, expiry and revocation tests pass
in embedded Postgres. Real parent onboarding and paired-device testing still need
the owner's account/PIN entry; the agent must not choose or request these secrets
in chat.


### Shared parent login

Migration `20261219232935_shared_parent_pin_setup.sql` was subsequently tested,
dry-run reviewed and applied while continuing the authorised setup work. A shared
parent setup account can configure both Darren and Nadine's distinct six-digit
PINs. Separate email logins are optional. The checked function restricts targets
to active parents in the same household, rejects duplicate parent PINs, expires
existing unlocks when a PIN changes and records who changed whose PIN. A paired
kiosk, even with parent mode unlocked, cannot change PINs: account-level sign-in
is required. Embedded Postgres tests cover these cases, including unlocking the
second parent's identity without linking a second email account.
