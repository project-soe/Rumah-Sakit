-- Phase 9 foundation: online patient registration intake.
-- Patient registration data is intentionally inaccessible through the public
-- Supabase Data API. Public writes will be added through a Turnstile-verified
-- Edge Function in a later step; never grant anon direct table access.

create table public.hospital_registration_settings (
  hospital_id uuid primary key references public.hospitals(id) on delete cascade,
  online_registration_enabled boolean not null default false,
  minimum_lead_days smallint not null default 0
    check (minimum_lead_days between 0 and 30),
  maximum_advance_days smallint not null default 30
    check (maximum_advance_days between 1 and 90),
  updated_at timestamptz not null default now(),
  check (minimum_lead_days <= maximum_advance_days)
);

alter table public.hospital_registration_settings enable row level security;
revoke all on table public.hospital_registration_settings from anon, authenticated;
grant select, insert, update on table public.hospital_registration_settings to authenticated;

create policy hospital_registration_settings_select_admin
  on public.hospital_registration_settings
  for select to authenticated
  using (public.is_hospital_admin(hospital_id));

create policy hospital_registration_settings_insert_admin
  on public.hospital_registration_settings
  for insert to authenticated
  with check (public.is_hospital_admin(hospital_id));

create policy hospital_registration_settings_update_admin
  on public.hospital_registration_settings
  for update to authenticated
  using (public.is_hospital_admin(hospital_id))
  with check (public.is_hospital_admin(hospital_id));

create table public.patient_registrations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  registration_code text not null,
  patient_name text not null
    check (char_length(btrim(patient_name)) between 2 and 160),
  birth_date date not null
    check (birth_date <= current_date),
  gender text not null
    check (gender in ('male', 'female', 'other', 'undisclosed')),
  phone text not null
    check (phone ~ '^\+?[0-9]{9,15}$'),
  email text
    check (email is null or (char_length(email) <= 254 and email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')),
  address text
    check (address is null or char_length(address) <= 500),
  department_id uuid,
  doctor_id uuid,
  requested_visit_date date not null
    check (requested_visit_date >= current_date),
  status text not null default 'submitted'
    check (status in ('submitted', 'reviewed', 'scheduled', 'cancelled')),
  consent_version text not null,
  consented_at timestamptz not null,
  status_token_hash bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint patient_registrations_hospital_code_key
    unique (hospital_id, registration_code),
  constraint patient_registrations_id_hospital_key
    unique (id, hospital_id),
  constraint patient_registrations_department_hospital_fk
    foreign key (department_id, hospital_id)
    references public.departments(id, hospital_id),
  constraint patient_registrations_doctor_hospital_fk
    foreign key (doctor_id, hospital_id)
    references public.doctors(id, hospital_id),
  constraint patient_registrations_doctor_requires_department
    check (doctor_id is null or department_id is not null)
);

create index patient_registrations_hospital_created_idx
  on public.patient_registrations (hospital_id, created_at desc);
create index patient_registrations_hospital_date_idx
  on public.patient_registrations (hospital_id, requested_visit_date, status);
create index patient_registrations_hospital_phone_idx
  on public.patient_registrations (hospital_id, phone, created_at desc);

alter table public.patient_registrations enable row level security;
revoke all on table public.patient_registrations from public, anon, authenticated;

comment on table public.hospital_registration_settings is
  'Pengaturan pendaftaran online per tenant. Default nonaktif; aktifkan hanya setelah Edge Function Turnstile dan kontrol akses petugas tersedia.';
comment on table public.patient_registrations is
  'Data pendaftaran awal non-klinis. Tidak boleh diakses langsung melalui Data API; akses wajib melalui fungsi server terverifikasi dan permission petugas.';
comment on column public.patient_registrations.status_token_hash is
  'Hash SHA-256 token status; token mentah hanya boleh dikirim sekali ke pemohon dan tidak disimpan.';
comment on column public.patient_registrations.patient_name is
  'Identitas pemohon pendaftaran. Jangan salin ke audit log tanpa redaksi.';
comment on column public.patient_registrations.requested_visit_date is
  'Tanggal kunjungan yang diminta, bukan konfirmasi jadwal atau janji temu.';
