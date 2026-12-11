-- Phase 10E-1 security assertions; no patient data or real user records are used.
do $test$
declare
  v_verify text;
  v_revoke text;
  v_permission text;
begin
  if to_regclass('public.hospital_doctor_accounts') is null
     or to_regclass('private.hospital_doctor_account_audit') is null then
    raise exception 'Doctor verification tables are missing';
  end if;

  if not coalesce((select relrowsecurity from pg_class where oid = 'public.hospital_doctor_accounts'::regclass), false) then
    raise exception 'Doctor account RLS is not enabled';
  end if;

  if has_table_privilege('anon', 'public.hospital_doctor_accounts', 'SELECT')
     or has_table_privilege('authenticated', 'private.hospital_doctor_account_audit', 'SELECT')
     or has_table_privilege('authenticated', 'private.hospital_doctor_account_audit', 'INSERT') then
    raise exception 'Doctor verification audit/table grants are too broad';
  end if;

  if has_function_privilege('anon', 'public.verify_hospital_doctor_account(uuid,uuid,uuid,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.revoke_hospital_doctor_account(uuid,uuid)', 'EXECUTE') then
    raise exception 'Anonymous execution of doctor verification RPC is allowed';
  end if;

  select pg_get_functiondef('public.verify_hospital_doctor_account(uuid,uuid,uuid,text)'::regprocedure) into v_verify;
  select pg_get_functiondef('public.revoke_hospital_doctor_account(uuid,uuid)'::regprocedure) into v_revoke;
  select pg_get_functiondef('public.has_hospital_permission(uuid,text)'::regprocedure) into v_permission;

  if position('public.is_hospital_admin' in v_verify) = 0
     or position('public.is_superadmin' in v_verify) = 0
     or position('doctor_credentials' in v_verify) = 0
     or position('hospital_staff' in v_verify) = 0 then
    raise exception 'Doctor verification RPC is missing required checks';
  end if;

  if position('clinical.records.read' in v_revoke) = 0
     or position('clinical.records.write' in v_revoke) = 0 then
    raise exception 'Doctor revocation does not remove clinical permissions';
  end if;

  if position('hospital_doctor_accounts' in v_permission) = 0
     or position('verification_status' in v_permission) = 0
     or position('public.is_superadmin' in v_permission) = 0 then
    raise exception 'Clinical permission helper is missing verified-doctor enforcement';
  end if;
end;
$test$;
