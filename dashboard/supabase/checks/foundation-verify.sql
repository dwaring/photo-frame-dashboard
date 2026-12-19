with migration as (
-- Catalogue-only post-deployment checks: no family records or secrets.
select version from supabase_migrations.schema_migrations
where version = '20261219222100'
),
tables as (
select c.relname as table_name, c.relrowsecurity as rls_enabled,
       has_table_privilege('anon', c.oid, 'SELECT') as anonymous_read,
       has_table_privilege('authenticated', c.oid, 'SELECT') as signed_in_read,
       has_table_privilege('authenticated', c.oid, 'INSERT') as direct_insert,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as direct_update,
       has_table_privilege('authenticated', c.oid, 'DELETE') as direct_delete
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in
('fc_households','fc_members','fc_accounts','fc_ledger') order by c.relname
),
policies as (
select tablename, policyname, roles, cmd, qual
from pg_policies where schemaname = 'public' and tablename like 'fc_%'
order by tablename, policyname
),
functions as (
select p.proname, p.prosecdef as security_definer, p.proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anonymous_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'family_private' order by p.proname
),
triggers as (
select t.tgname, t.tgenabled from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'fc_ledger' and not t.tgisinternal
order by t.tgname
)
select jsonb_build_object(
'migration', (select coalesce(jsonb_agg(to_jsonb(migration)), '[]'::jsonb) from migration),
'tables', (select coalesce(jsonb_agg(to_jsonb(tables)), '[]'::jsonb) from tables),
'policies', (select coalesce(jsonb_agg(to_jsonb(policies)), '[]'::jsonb) from policies),
'functions', (select coalesce(jsonb_agg(to_jsonb(functions)), '[]'::jsonb) from functions),
'triggers', (select coalesce(jsonb_agg(to_jsonb(triggers)), '[]'::jsonb) from triggers)
) as verification;
