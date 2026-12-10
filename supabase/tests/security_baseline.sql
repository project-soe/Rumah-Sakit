-- Read-only security baseline for the Rumah-Sakit Supabase project.
-- Run this script in the Supabase SQL Editor after migrations.
-- It performs catalog/privilege assertions only; it does not change schema or data.

do $security_baseline$
declare
  v_count integer;
  v_names text;
begin
  -- Every exposed public base table must have RLS enabled.
  select count(*) into v_count
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity;

  if v_count <> 0 then
    raise exception 'Security baseline failed: % public tables have RLS disabled', v_count;
  end if;

  -- These tables must never be readable by anonymous visitors.
  select string_agg(t.table_name, ', ' order by t.table_name) into v_names
  from (values
    ('audit_logs'),
    ('doctor_credentials'),
    ('hospital_members'),
    ('hospital_room_operations'),
    ('invitations'),
    ('tenant_subscriptions'),
    ('user_roles')
  ) as t(table_name)
  where to_regclass(format('public.%I', t.table_name)) is not null
    and has_table_privilege('anon', format('public.%I', t.table_name), 'SELECT');

  if v_names is not null then
    raise exception 'Security baseline failed: anon has SELECT on sensitive tables: %', v_names;
  end if;

  -- SECURITY DEFINER functions must pin search_path to prevent object-shadowing.
  select count(*) into v_count
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and not exists (
      select 1
      from unnest(coalesce(p.proconfig, array[]::text[])) as setting
      where setting like 'search_path=%'
    );

  if v_count <> 0 then
    raise exception 'Security baseline failed: % SECURITY DEFINER functions do not pin search_path', v_count;
  end if;

  -- Only the boolean active-tenant helper is intentionally executable by anon.
  select string_agg(p.proname, ', ' order by p.proname) into v_names
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and has_function_privilege('anon', p.oid, 'EXECUTE')
    and p.proname <> 'is_hospital_public';

  if v_names is not null then
    raise exception 'Security baseline failed: unexpected anon-executable SECURITY DEFINER functions: %', v_names;
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'is_hospital_public'
      and p.prosecdef
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  ) then
    raise exception 'Security baseline failed: expected public active-tenant helper is missing';
  end if;

  -- platform_settings intentionally exposes only rows marked is_public via RLS.
  if not exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'platform_settings'
      and c.relrowsecurity
  ) or not exists (
    select 1
    from pg_catalog.pg_policies p
    where p.schemaname = 'public'
      and p.tablename = 'platform_settings'
      and p.policyname = 'settings_select_public'
      and p.cmd = 'SELECT'
      and 'anon' = any(p.roles)
      and p.qual = 'is_public'
  ) then
    raise exception 'Security baseline failed: platform_settings public-read policy is missing or changed';
  end if;

  -- Views in exposed public schema must use security_invoker to respect RLS.
  select count(*) into v_count
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'v'
    and not coalesce(c.reloptions @> array['security_invoker=true'], false);

  if v_count <> 0 then
    raise exception 'Security baseline failed: % public views do not use security_invoker=true', v_count;
  end if;

  raise notice 'Security baseline passed: RLS, sensitive table grants, SECURITY DEFINER search_path, anon RPC exposure, public settings policy, and view security.';
end;
$security_baseline$;
