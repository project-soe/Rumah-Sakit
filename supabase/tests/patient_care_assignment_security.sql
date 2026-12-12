-- Phase 10E-3 security assertions. No patient data is used.
do $test$
declare
  v_policy text;
  v_search text;
begin
  if has_function_privilege('anon','public.search_patients_for_care_assignment(uuid,text)','execute') then
    raise exception 'Anonymous patient identity search is allowed';
  end if;

  if not has_function_privilege('authenticated','public.search_patients_for_care_assignment(uuid,text)','execute') then
    raise exception 'Authenticated Hospital Admin cannot call identity search RPC';
  end if;

  select qual into v_policy
  from pg_policies
  where schemaname='public'
    and tablename='patients'
    and policyname='patients_select_identity_permission';

  if v_policy is null
     or position('patient_care_assignments' in v_policy) = 0
     or position('hospital_doctor_accounts' in v_policy) = 0 then
    raise exception 'Patient SELECT policy is missing verified doctor assignment scope';
  end if;

  if position('not (exists' in lower(v_policy)) = 0
     and position('not exists' in lower(v_policy)) = 0 then
    raise exception 'Verified doctors are not excluded from broad non-clinical identity access';
  end if;

  select pg_get_functiondef('public.search_patients_for_care_assignment(uuid,text)'::regprocedure)
    into v_search;

  if position('is_hospital_admin' in v_search) = 0
     or position('is_superadmin' in v_search) = 0
     or position('length(v_query) < 2' in v_search) = 0 then
    raise exception 'Admin identity search RPC is missing role or query-length checks';
  end if;
end;
$test$;
