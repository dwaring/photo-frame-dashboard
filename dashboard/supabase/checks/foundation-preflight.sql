-- Read-only catalogue inspection. No user records or secrets are selected.
select n.nspname as schema_name, c.relname as object_name, c.relkind,
       c.relrowsecurity as rls_enabled
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'family_private', 'supabase_migrations')
  and c.relkind in ('r', 'p', 'v', 'm', 'S')
order by 1, 2;

select n.nspname as schema_name, p.proname as function_name,
       pg_catalog.pg_get_function_identity_arguments(p.oid) as arguments
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'family_private'
order by 1, 2;
