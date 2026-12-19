select jsonb_build_object(
  'migration',(select count(*) from supabase_migrations.schema_migrations where version='20261219224839'),
  'public_tables_without_rls',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'fc_%' and c.relkind='r' and not c.relrowsecurity),
  'workflow_direct_writes',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'fc_%' and c.relkind='r' and (has_table_privilege('authenticated',c.oid,'INSERT') or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'SELECT'))),
  'private_access_tables',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='family_private' and c.relkind='r' and c.relrowsecurity),
  'private_tables_with_browser_grants',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='family_private' and c.relkind='r' and (has_table_privilege('authenticated',c.oid,'SELECT') or has_table_privilege('authenticated',c.oid,'INSERT') or has_table_privilege('authenticated',c.oid,'UPDATE'))),
  'anonymous_can_call_action',has_function_privilege('anon','public.fc_action(text,jsonb)','EXECUTE'),
  'anonymous_can_call_snapshot',has_function_privilege('anon','public.fc_snapshot()','EXECUTE'),
  'signed_in_can_call_action',has_function_privilege('authenticated','public.fc_action(text,jsonb)','EXECUTE')
) as verification;
