-- Structural security assertions for controlled registration-to-patient conversion.
do $registration_conversion_security$
declare
  v_definer boolean;
  v_config text[];
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='patient_registrations'
      and column_name='patient_id' and is_nullable='YES'
  ) then
    raise exception 'patient_registrations.patient_id must be nullable before conversion';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='public.patient_registrations'::regclass
      and conname='patient_registrations_patient_hospital_fk'
  ) then
    raise exception 'registration patient link must enforce same-hospital composite FK';
  end if;

  if has_table_privilege('anon','private.patient_registration_conversion_audit','SELECT')
     or has_table_privilege('authenticated','private.patient_registration_conversion_audit','SELECT')
     or has_table_privilege('authenticated','private.patient_registration_conversion_audit','INSERT') then
    raise exception 'conversion audit must remain private';
  end if;

  if has_function_privilege('anon','public.convert_patient_registration(uuid,uuid)','EXECUTE')
     or has_function_privilege('public','public.convert_patient_registration(uuid,uuid)','EXECUTE') then
    raise exception 'conversion RPC must not be executable by anon or PUBLIC';
  end if;

  if not has_function_privilege('authenticated','public.convert_patient_registration(uuid,uuid)','EXECUTE') then
    raise exception 'authenticated users need RPC execute privilege; authorization is enforced inside function';
  end if;

  select p.prosecdef,p.proconfig into v_definer,v_config
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='convert_patient_registration';

  if v_definer is distinct from true then
    raise exception 'conversion RPC must use controlled definer privileges to access private registration table';
  end if;

  if not coalesce(v_config @> array['search_path=""'],false) then
    raise exception 'conversion RPC must use an empty search_path';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='public.patient_registrations'::regclass
      and conname='patient_registrations_conversion_audit_check'
  ) then
    raise exception 'conversion actor/time fields must be all-null or all-present with patient link';
  end if;
end;
$registration_conversion_security$;
