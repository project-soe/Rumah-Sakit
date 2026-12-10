-- Read-only security assertions for the online registration foundation.
do $registration_security$
declare
  v_rls boolean;
  v_privileges integer;
begin
  select c.relrowsecurity into v_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'patient_registrations';

  if v_rls is distinct from true then
    raise exception 'patient_registrations must have RLS enabled';
  end if;

  select count(*) into v_privileges
  from information_schema.role_table_grants
  where table_schema = 'public'
    and table_name = 'patient_registrations'
    and grantee in ('PUBLIC', 'anon', 'authenticated')
    and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE');

  if v_privileges <> 0 then
    raise exception 'patient_registrations must not expose direct Data API grants';
  end if;

  select c.relrowsecurity into v_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'hospital_registration_settings';

  if v_rls is distinct from true then
    raise exception 'hospital_registration_settings must have RLS enabled';
  end if;
end
$registration_security$;
