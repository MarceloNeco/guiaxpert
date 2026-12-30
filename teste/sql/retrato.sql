-- teste/sql/retrato.sql — a picture of "who sees what": policies, table grants, function grants, row security,
-- checks and triggers. Taken before and after the change; the two must be equal (criterion P13).
-- Left out on purpose: what the change is supposed to add (the new function and the new check).
select 'policy|' || c.relname || '|' || p.polname || '|' || p.polcmd::text || '|' ||
       coalesce((select string_agg(r.rolname, ',' order by r.rolname) from pg_roles r where r.oid = any (p.polroles)), 'public') || '|' ||
       coalesce(pg_get_expr(p.polqual, p.polrelid), '') || '|' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
  from pg_policy p join pg_class c on c.oid = p.polrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'
union all
select 'rls|' || c.relname || '|' || c.relrowsecurity::text || '|' || c.relforcerowsecurity::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
union all
select 'grant-table|' || g.table_name || '|' || g.grantee || '|' || g.privilege_type
  from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name <> 'sol_apps'
union all
select 'grant-function|' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')|' || coalesce(p.proacl::text, 'default') ||
       '|definer=' || p.prosecdef::text || '|' || coalesce(array_to_string(p.proconfig, ','), '')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname <> 'guiaxpert_anonimizar'
union all
select 'check|' || c.relname || '|' || k.conname || '|' || pg_get_constraintdef(k.oid)
  from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and k.contype in ('c', 'p', 'u') and k.conname <> 'guiaxpert_dados_sem_saude'
union all
select 'trigger|' || c.relname || '|' || t.tgname || '|' || pg_get_triggerdef(t.oid)
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and not t.tgisinternal
order by 1;
