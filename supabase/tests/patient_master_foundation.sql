-- Read-only structural security assertions for the patient master foundation.
do $$
declare
  v_rls boolean;
  v_count integer;
begin
  select c.relrowsecurity into v_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'patients';
  if v_rls is distinct from true then
    raise exception 'patients must have RLS enabled';
  end if;

  select count(*) into v_count
  from information_schema.role_table_grants
  where table_schema = 'public'
    and table_name = 'patients'
    and grantee in ('anon', 'PUBLIC')
    and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE');
  if v_count <> 0 then
    raise exception 'patients must not be granted to anon or PUBLIC';
  end if;

  if not has_table_privilege('authenticated', 'public.patients', 'SELECT')
     or not has_any_column_privilege('authenticated', 'public.patients', 'INSERT')
     or not has_any_column_privilege('authenticated', 'public.patients', 'UPDATE') then
    raise exception 'authenticated must have only the required patient master operations';
  end if;

  if has_table_privilege('authenticated', 'public.patients', 'DELETE') then
    raise exception 'authenticated must not be able to delete patient master rows';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'patients'
      and policyname = 'patients_select_identity_permission'
  ) then
    raise exception 'patient identity SELECT policy is missing';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'patients'
      and policyname = 'patients_insert_identity_manage'
  ) then
    raise exception 'patient identity INSERT policy is missing';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'patients'
      and policyname = 'patients_update_identity_manage'
  ) then
    raise exception 'patient identity UPDATE policy is missing';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.patients'::regclass
      and conname = 'patients_number_per_hospital_unique'
  ) then
    raise exception 'patient number must be unique within each hospital';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.hospital_member_permissions'::regclass
      and conname = 'hospital_member_permissions_permission_code_check'
      and pg_get_constraintdef(oid) ilike '%patient.identity.manage%'
  ) then
    raise exception 'patient.identity.manage permission code is missing';
  end if;

  if has_table_privilege('anon', 'public.patient_registrations', 'SELECT')
     or has_table_privilege('anon', 'public.patient_registrations', 'INSERT') then
    raise exception 'public registration table must remain inaccessible to anon';
  end if;
end;
$$;
