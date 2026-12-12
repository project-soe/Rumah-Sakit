-- Phase 10E-3: expose a minimal identity search to Hospital Admin for care assignment only.
-- Hospital Admin never receives clinical note or encounter read privileges.

create or replace function public.search_patients_for_care_assignment(
  p_hospital_id uuid,
  p_query text
)
returns table (
  id uuid,
  patient_number text,
  full_name text,
  birth_date date,
  phone text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_query text := trim(coalesce(p_query, ''));
begin
  if auth.uid() is null
     or not public.is_hospital_admin(p_hospital_id)
     or public.is_superadmin() then
    raise exception 'Only Hospital Admin can search patients for care assignment'
      using errcode = '42501';
  end if;

  if length(v_query) < 2 or length(v_query) > 100 then
    raise exception 'Search query must contain between 2 and 100 characters'
      using errcode = '22023';
  end if;

  return query
  select p.id, p.patient_number, p.full_name, p.birth_date, p.phone
  from public.patients p
  where p.hospital_id = p_hospital_id
    and (
      p.full_name ilike '%' || v_query || '%'
      or p.patient_number ilike '%' || v_query || '%'
    )
  order by p.full_name
  limit 30;
end;
$function$;

revoke all on function public.search_patients_for_care_assignment(uuid, text) from public, anon;
grant execute on function public.search_patients_for_care_assignment(uuid, text) to authenticated;

comment on function public.search_patients_for_care_assignment(uuid, text) is
  'Hospital Admin-only limited patient identity search to assign a verified treating doctor. Does not return or grant access to clinical data.';

-- A verified doctor must never obtain tenant-wide identity visibility from a second
-- non-clinical permission (for example billing.read). Their patient search remains
-- limited to currently assigned patients only.
drop policy if exists patients_select_identity_permission on public.patients;
create policy patients_select_identity_permission
  on public.patients
  for select to authenticated
  using (
    (
      not exists (
        select 1 from public.hospital_doctor_accounts da
        where da.hospital_id = patients.hospital_id
          and da.user_id = (select auth.uid())
          and da.verification_status = 'verified'
      )
      and (
        public.has_hospital_permission(hospital_id, 'patient.identity.read')
        or public.has_hospital_permission(hospital_id, 'patient.identity.manage')
        or public.has_hospital_permission(hospital_id, 'billing.read')
        or public.has_hospital_permission(hospital_id, 'billing.manage')
      )
    )
    or (
      public.has_hospital_permission(hospital_id, 'clinical.records.read')
      and exists (
        select 1
        from public.hospital_doctor_accounts da
        join public.patient_care_assignments ca
          on ca.hospital_id = da.hospital_id
         and ca.doctor_id = da.doctor_id
         and ca.patient_id = patients.id
         and ca.assignment_status = 'active'
        where da.hospital_id = patients.hospital_id
          and da.user_id = (select auth.uid())
          and da.verification_status = 'verified'
      )
    )
  );
