-- Phase 10E-2 structural/security assertions. Uses no patient data.
do $test$
declare
  v_history text;
  v_assign text;
  v_save text;
begin
  if to_regclass('public.patient_care_assignments') is null
     or to_regclass('public.patient_encounters') is null
     or to_regclass('public.clinical_notes') is null
     or to_regclass('private.clinical_record_access_audit') is null then
    raise exception 'RME tables are missing';
  end if;

  if not (select relrowsecurity from pg_class where oid='public.patient_care_assignments'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.patient_encounters'::regclass)
     or not (select relrowsecurity from pg_class where oid='public.clinical_notes'::regclass)
     or not (select relrowsecurity from pg_class where oid='private.clinical_record_access_audit'::regclass) then
    raise exception 'RLS must be enabled on all RME tables';
  end if;

  if has_table_privilege('anon','public.patient_encounters','SELECT')
     or has_table_privilege('authenticated','public.patient_encounters','SELECT')
     or has_table_privilege('anon','public.clinical_notes','SELECT')
     or has_table_privilege('authenticated','public.clinical_notes','SELECT')
     or has_table_privilege('authenticated','public.clinical_notes','INSERT')
     or has_table_privilege('authenticated','public.clinical_notes','UPDATE')
     or has_table_privilege('authenticated','private.clinical_record_access_audit','SELECT') then
    raise exception 'Direct API access to clinical notes or audit is too broad';
  end if;

  if has_function_privilege('anon','public.get_patient_clinical_history(uuid)','EXECUTE')
     or has_function_privilege('anon','public.assign_patient_care(uuid,uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.save_clinical_note(uuid,text,text,text,text)','EXECUTE') then
    raise exception 'Anonymous execution of RME RPC is allowed';
  end if;

  select pg_get_functiondef('public.get_patient_clinical_history(uuid)'::regprocedure) into v_history;
  select pg_get_functiondef('public.assign_patient_care(uuid,uuid,uuid)'::regprocedure) into v_assign;
  select pg_get_functiondef('public.save_clinical_note(uuid,text,text,text,text)'::regprocedure) into v_save;

  if position('history_viewed' in v_history) = 0
     or position('patient_care_assignments' in v_history) = 0
     or position('clinical.records.read' in v_history) = 0 then
    raise exception 'History RPC is missing assignment, permission, or access audit checks';
  end if;

  if position('is_hospital_admin' in v_assign) = 0
     or position('is_superadmin' in v_assign) = 0
     or position('verification_status' in v_assign) = 0 then
    raise exception 'Patient assignment RPC is missing admin/verified doctor checks';
  end if;

  if position('Signed notes are immutable' in v_save) = 0
     or position('clinical.records.write' in v_save) = 0
     or position('patient_care_assignments' in v_save) = 0 then
    raise exception 'Clinical note write RPC is missing signature or authorization checks';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname='public' and indexname='patient_care_assignments_one_active_doctor'
  ) then
    raise exception 'Unique active patient-doctor assignment index is missing';
  end if;
end;
$test$;
