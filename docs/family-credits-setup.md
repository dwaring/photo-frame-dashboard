# Family Credits — Supabase setup

Status: CLI linked to the hosted project; a read-only Auth health check returned
HTTP 200. User sign-in, database permissions and application workflows are not yet verified. The owner-approved foundation schema is deployed; see `family-credits-foundation.md`. Existing dashboard integrations are separate.

Run from `dashboard/`:

```sh
npx supabase login
npx supabase link --project-ref bxecjnxcvarshlbkkkia
```

Login is interactive: keep tokens and any database password in your terminal,
not chat. The Supabase plugin may open browser sign-in on its first MCP call.

The ignored `.env.local` needs `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY`. Never add secret keys or database passwords
with a `VITE_` prefix. The shared client is `js/lib/supabase.js`; it is lazy so
existing dashboard views do not initiate Supabase sessions.

Hosted-first development does not need Docker or `supabase start`. Record all
schema changes as migrations under `dashboard/supabase/migrations/`. Review
SQL and a dry run before approving hosted application. Do not push generated
local Auth configuration wholesale to the hosted project.

Planned features: Auth, transactional ledger and household permissions first,
then Realtime. Storage and Edge Functions only if required by implementation.
No family records should be anonymously readable.

Run the existing dashboard with `npm run dev -- --host 127.0.0.1` and open
http://127.0.0.1:5173/ or use the repository's `Start Dashboard.command` launcher.
Family Credits UI is not yet implemented. Run `npm run build` after changes.


## Current UI and shared-device approach

Family Credits is a screen in the existing dashboard menu (`/#family-credits`).
Children do not need accounts, email addresses or passwords. A parent connects
this dashboard once; children then tap their name. Parent controls use individual
six-digit PINs, checked in the database and limited to five-minute unlocks.
The workflow migration and background-device Auth setting are now applied with
owner approval. See `family-credits-workflows.md` and `dashboard/family-credits/README.md`
for current scope and deployment status. No new web deployment has been made.
