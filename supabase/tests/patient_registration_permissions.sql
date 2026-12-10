-- Read-only structural security assertions for registration permissions.
do $$
declare
  v_rls boolean;
  v_count integer;
begin
  select c.relrowsecurity into v_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'hospital_member_permissions';
  if v_rls is distinct from true then
    raise exception 'hospital_member_permissions must have RLS enabled';
  end if;

  select c.relrowsecurity into v_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'patient_registrations';
  if v_rls is distinct from true then
    raise exception 'patient_registrations must have RLS enabled';
  end if;

  select count(*) into v_count
  from information_schema.role_table_grants
  where table_schema = 'public'
    and table_name = 'patient_registrations'
    and grantee in ('anon', 'PUBLIC')
    and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE');
  if v_count <> 0 then
    raise exception 'patient_registrations must not be granted to anon or PUBLIC';
  end if;

  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'has_hospital_permission'
      and pg_get_function_identity_arguments(p.oid) = 'target_hospital_id uuid, required_permission text'
  ) then
    raise exception 'has_hospital_permission function is missing';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'patient_registrations'
      and policyname = 'patient_registrations_select_permission'
  ) then
    raise exception 'registration SELECT permission policy is missing';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'patient_registrations'
      and policyname = 'patient_registrations_update_permission'
  ) then
    raise exception 'registration UPDATE permission policy is missing';
  end if;
end;
$$;
