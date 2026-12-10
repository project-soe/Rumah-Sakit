-- Phase 10A: tenant-scoped patient master foundation.
-- Patient identity is separate from public registration intake and clinical records.
-- No automatic matching/merging is performed.

alter table public.hospital_member_permissions
  drop constraint hospital_member_permissions_permission_code_check;

alter table public.hospital_member_permissions
  add constraint hospital_member_permissions_permission_code_check
  check (permission_code in (
    'registration.read',
    'registration.manage',
    'patient.identity.read',
    'patient.identity.manage',
    'billing.read',
    'billing.manage',
    'clinical.records.read',
    'clinical.records.write'
  ));

create or replace function public.has_hospital_permission(
  target_hospital_id uuid,
  required_permission text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    (select auth.uid()) is not null
    and required_permission in (
      'registration.read',
      'registration.manage',
      'patient.identity.read',
      'patient.identity.manage',
      'billing.read',
      'billing.manage',
      'clinical.records.read',
      'clinical.records.write'
    )
    and exists (
      select 1
      from public.hospital_member_permissions hp
      join public.hospital_members hm
        on hm.hospital_id = hp.hospital_id
       and hm.user_id = hp.user_id
      join public.profiles p on p.id = hm.user_id
      join public.hospitals h on h.id = hm.hospital_id
      where hp.hospital_id = target_hospital_id
        and hp.user_id = (select auth.uid())
        and hp.permission_code = required_permission
        and hm.is_active
        and p.is_active
        and h.status = 'active'
        and h.deleted_at is null
    );
$function$;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  patient_number text not null check (
    patient_number = btrim(patient_number)
    and char_length(patient_number) between 1 and 32
  ),
  full_name text not null check (
    full_name = btrim(full_name)
    and char_length(full_name) between 2 and 160
  ),
  birth_date date not null,
  gender text not null check (char_length(btrim(gender)) between 1 and 32),
  phone text not null check (
    phone = btrim(phone)
    and char_length(phone) between 5 and 32
  ),
  email text check (email is null or char_length(email) <= 254),
  address text check (address is null or char_length(address) <= 500),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint patients_id_hospital_unique unique (id, hospital_id),
  constraint patients_number_per_hospital_unique unique (hospital_id, patient_number)
);

create index patients_hospital_name_search_idx
  on public.patients (hospital_id, lower(full_name));

create index patients_hospital_phone_lookup_idx
  on public.patients (hospital_id, phone);

alter table public.patients enable row level security;

revoke all on table public.patients from public, anon, authenticated;
grant select on table public.patients to authenticated;
grant insert (
  hospital_id, patient_number, full_name, birth_date, gender, phone, email, address
) on table public.patients to authenticated;
grant update (
  full_name, birth_date, gender, phone, email, address, updated_at
) on table public.patients to authenticated;

create policy patients_select_identity_permission
  on public.patients
  for select to authenticated
  using (
    public.has_hospital_permission(hospital_id, 'patient.identity.read')
    or public.has_hospital_permission(hospital_id, 'patient.identity.manage')
    or public.has_hospital_permission(hospital_id, 'billing.read')
    or public.has_hospital_permission(hospital_id, 'billing.manage')
    or public.has_hospital_permission(hospital_id, 'clinical.records.read')
    or public.has_hospital_permission(hospital_id, 'clinical.records.write')
  );

create policy patients_insert_identity_manage
  on public.patients
  for insert to authenticated
  with check (
    public.has_hospital_permission(hospital_id, 'patient.identity.manage')
    and created_by = (select auth.uid())
  );

create policy patients_update_identity_manage
  on public.patients
  for update to authenticated
  using (public.has_hospital_permission(hospital_id, 'patient.identity.manage'))
  with check (public.has_hospital_permission(hospital_id, 'patient.identity.manage'));

comment on table public.patients is
  'Master identitas pasien per rumah sakit. Tidak menyimpan rekam medis klinis dan tidak dapat diakses publik.';
comment on column public.patients.patient_number is
  'Nomor rekam medis lokal yang unik per rumah sakit; penerbitan otomatis akan ditambahkan pada tahap berikutnya.';
comment on function public.has_hospital_permission(uuid, text) is
  'Pemeriksaan izin eksplisit anggota aktif pada tenant aktif. Tidak memberikan akses otomatis kepada hospital_admin atau superadmin.';
