select jsonb_build_object(
 'migration',(select count(*) from supabase_migrations.schema_migrations where version='20261220001001'),
 'private_tables',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='family_private' and c.relname in ('chore_bridge','chore_people','chore_requirements','chore_approvals') and c.relrowsecurity),
 'browser_table_grants',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='family_private' and c.relname in ('chore_bridge','chore_people','chore_requirements','chore_approvals') and (has_table_privilege('authenticated',c.oid,'SELECT') or has_table_privilege('authenticated',c.oid,'INSERT') or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'SELECT'))),
 'service_can_execute',has_function_privilege('service_role','public.fc_chore_bridge(text,uuid,jsonb,jsonb)','EXECUTE'),
 'browser_can_execute',has_function_privilege('authenticated','public.fc_chore_bridge(text,uuid,jsonb,jsonb)','EXECUTE'),
 'anonymous_can_execute',has_function_privilege('anon','public.fc_chore_bridge(text,uuid,jsonb,jsonb)','EXECUTE'),
 'parent_snapshot_executable',has_function_privilege('authenticated','public.fc_snapshot()','EXECUTE'),
 'daily_award_unique',(select count(*) from pg_indexes where schemaname='public' and indexname='fc_ledger_daily_once' and indexdef like 'CREATE UNIQUE INDEX%')
) as verification;
