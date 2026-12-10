-- Structural security assertions for database-generated patient numbers.
do $$
declare
  v_function_security_definer boolean;
  v_function_config text[];
begin
  if has_column_privilege('authenticated', 'public.patients', 'patient_number', 'INSERT') then
    raise exception 'authenticated must not supply patient_number';
  end if;

  if has_table_privilege('anon', 'private.patient_number_counters', 'SELECT')
     or has_table_privilege('authenticated', 'private.patient_number_counters', 'SELECT')
     or has_table_privilege('authenticated', 'private.patient_number_counters', 'INSERT')
     or has_table_privilege('authenticated', 'private.patient_number_counters', 'UPDATE') then
    raise exception 'patient number counters must remain private';
  end if;

  if has_function_privilege('anon', 'private.assign_patient_number()', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.assign_patient_number()', 'EXECUTE') then
    raise exception 'trigger function must not be directly executable by API roles';
  end if;

  select p.prosecdef, p.proconfig
    into v_function_security_definer, v_function_config
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = 'assign_patient_number';

  if v_function_security_definer is distinct from true then
    raise exception 'allocator must execute with controlled definer privileges';
  end if;

  if not coalesce(v_function_config @> array['search_path=""'], false) then
    raise exception 'allocator must use an empty search_path';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.patients'::regclass
      and tgname = 'patients_assign_patient_number'
      and not tgisinternal
  ) then
    raise exception 'patient number trigger is missing';
  end if;
end;
$$;
