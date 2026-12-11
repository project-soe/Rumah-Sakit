-- Phase 10D: controlled conversion/linking of online registrations to patient master.
-- The RPC is the only supported path: it enforces both granular permissions,
-- tenant scope, one-time conversion, and a minimal audit trail.

alter table public.patient_registrations
  add column patient_id uuid,
  add column converted_by uuid references auth.users(id),
  add column converted_at timestamptz,
  add constraint patient_registrations_patient_hospital_fk
    foreign key (patient_id, hospital_id)
    references public.patients(id, hospital_id),
  add constraint patient_registrations_conversion_audit_check
    check (
      (patient_id is null and converted_by is null and converted_at is null)
      or
      (patient_id is not null and converted_by is not null and converted_at is not null)
    );

create index patient_registrations_hospital_patient_idx
  on public.patient_registrations (hospital_id, patient_id)
  where patient_id is not null;

create table private.patient_registration_conversion_audit (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  registration_id uuid not null,
  patient_id uuid not null,
  actor_user_id uuid not null references auth.users(id),
  action text not null check (action in ('created_patient', 'linked_existing_patient')),
  created_at timestamptz not null default now(),
  constraint patient_registration_conversion_audit_registration_fk
    foreign key (registration_id, hospital_id)
    references public.patient_registrations(id, hospital_id),
  constraint patient_registration_conversion_audit_patient_fk
    foreign key (patient_id, hospital_id)
    references public.patients(id, hospital_id)
);

alter table private.patient_registration_conversion_audit enable row level security;
revoke all on table private.patient_registration_conversion_audit from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

create or replace function public.convert_patient_registration(
  p_registration_id uuid,
  p_existing_patient_id uuid default null
)
returns table (
  patient_id uuid,
  patient_number text,
  created_new_patient boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_registration public.patient_registrations%rowtype;
  v_patient_id uuid;
  v_patient_number text;
  v_created boolean := false;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select *
    into v_registration
    from public.patient_registrations
   where id = p_registration_id
   for update;

  if not found then
    raise exception 'Registration not found' using errcode = 'P0002';
  end if;

  if not public.has_hospital_permission(v_registration.hospital_id, 'registration.manage')
     or not public.has_hospital_permission(v_registration.hospital_id, 'patient.identity.manage') then
    raise exception 'Missing registration.manage or patient.identity.manage permission'
      using errcode = '42501';
  end if;

  if v_registration.status = 'cancelled' then
    raise exception 'Cancelled registrations cannot be converted' using errcode = '22023';
  end if;

  if v_registration.patient_id is not null then
    raise exception 'Registration is already linked to a patient' using errcode = '23505';
  end if;

  if p_existing_patient_id is null then
    insert into public.patients (
      hospital_id, full_name, birth_date, gender, phone, email, address, created_by
    )
    values (
      v_registration.hospital_id,
      v_registration.patient_name,
      v_registration.birth_date,
      v_registration.gender,
      v_registration.phone,
      v_registration.email,
      v_registration.address,
      v_actor
    )
    returning id, patient_number into v_patient_id, v_patient_number;
    v_created := true;
  else
    select p.id, p.patient_number
      into v_patient_id, v_patient_number
      from public.patients p
     where p.id = p_existing_patient_id
       and p.hospital_id = v_registration.hospital_id;

    if not found then
      raise exception 'Patient not found in this hospital' using errcode = 'P0002';
    end if;
  end if;

  update public.patient_registrations
     set patient_id = v_patient_id,
         converted_by = v_actor,
         converted_at = now(),
         updated_at = now()
   where id = v_registration.id
     and hospital_id = v_registration.hospital_id;

  insert into private.patient_registration_conversion_audit (
    hospital_id, registration_id, patient_id, actor_user_id, action
  )
  values (
    v_registration.hospital_id,
    v_registration.id,
    v_patient_id,
    v_actor,
    case when v_created then 'created_patient' else 'linked_existing_patient' end
  );

  return query select v_patient_id, v_patient_number, v_created;
end;
$function$;

revoke all on function public.convert_patient_registration(uuid, uuid) from public, anon;
grant execute on function public.convert_patient_registration(uuid, uuid) to authenticated;

comment on function public.convert_patient_registration(uuid, uuid) is
  'Atomically creates a patient from a registration or links an explicitly selected existing patient. Requires registration.manage and patient.identity.manage; never auto-matches.';
comment on column public.patient_registrations.patient_id is
  'Explicit staff-confirmed link to the patient master in the same hospital. Null until converted.';
