-- Read-only structural assertions for server-side registration intake.
do $$
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='registration_intake_rate_limits' and c.relrowsecurity
  ) then raise exception 'rate limit table must have RLS enabled'; end if;

  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema='public' and table_name='registration_intake_rate_limits'
      and grantee in ('anon','authenticated','PUBLIC')
      and privilege_type in ('SELECT','INSERT','UPDATE','DELETE')
  ) then raise exception 'rate limit table must not be exposed to public roles'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='get_registration_turnstile_secret'
      and has_function_privilege('service_role', p.oid, 'EXECUTE')
      and not has_function_privilege('anon', p.oid, 'EXECUTE')
      and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ) then raise exception 'Turnstile secret accessor grants are incorrect'; end if;

  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='consume_registration_rate_limit'
      and has_function_privilege('service_role', p.oid, 'EXECUTE')
      and not has_function_privilege('anon', p.oid, 'EXECUTE')
      and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ) then raise exception 'rate limit function grants are incorrect'; end if;
end;
$$;
