-- Phase 10C: database-generated patient numbers and controlled master creation.
-- Number allocation is atomic and remains tenant-scoped.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.patient_number_counters (
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  number_year integer not null check (number_year between 2000 and 9999),
  last_number bigint not null check (last_number > 0),
  primary key (hospital_id, number_year)
);

alter table private.patient_number_counters enable row level security;
revoke all on table private.patient_number_counters from public, anon, authenticated;

create or replace function private.assign_patient_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_year integer := extract(year from current_date)::integer;
  v_number bigint;
begin
  if (select auth.uid()) is null
     or not public.has_hospital_permission(new.hospital_id, 'patient.identity.manage')
     or new.created_by is distinct from (select auth.uid()) then
    raise exception 'Not authorized to create a patient'
      using errcode = '42501';
  end if;

  insert into private.patient_number_counters (hospital_id, number_year, last_number)
  values (new.hospital_id, v_year, 1)
  on conflict (hospital_id, number_year)
  do update set last_number = private.patient_number_counters.last_number + 1
  returning last_number into v_number;

  new.patient_number := 'RM-' || v_year::text || '-' || lpad(v_number::text, 6, '0');
  return new;
end;
$function$;

revoke all on function private.assign_patient_number() from public, anon, authenticated;

create trigger patients_assign_patient_number
  before insert on public.patients
  for each row execute function private.assign_patient_number();

revoke insert (patient_number) on table public.patients from authenticated;

comment on table private.patient_number_counters is
  'Internal atomic counter for tenant-local patient numbers. Not exposed through the Supabase Data API.';
comment on function private.assign_patient_number() is
  'Trigger-only allocator. Requires patient.identity.manage and creates a hospital-local annual RM number.';
