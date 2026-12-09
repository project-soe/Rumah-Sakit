-- Migration: departments, doctors, doctor_schedules, doctor_credentials, nurses
-- Relasi antar tabel tenant memakai kunci komposit (id, hospital_id) agar tidak bisa lintas tenant.
-- Baca publik: is_active, belum soft-deleted, tenant aktif. Anggota tenant melihat semuanya.
-- Tulis: Hospital Admin tenant sendiri atau Superadmin (permission Hospital Staff dikerjakan kemudian).

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  name text not null check (char_length(name) between 2 and 200),
  description text check (char_length(description) <= 5000),
  is_active boolean not null default true,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  unique (id, hospital_id)
);

create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  department_id uuid,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  full_name text not null check (char_length(full_name) between 2 and 200),
  academic_title text check (char_length(academic_title) <= 100),
  specialization text check (char_length(specialization) <= 200),
  bio text check (char_length(bio) <= 5000),
  education text check (char_length(education) <= 3000),
  experience text check (char_length(experience) <= 3000),
  photo_path text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  unique (id, hospital_id),
  foreign key (department_id, hospital_id)
    references public.departments (id, hospital_id) on delete set null (department_id)
);
create index doctors_department_idx on public.doctors (hospital_id, department_id);
create index doctors_public_list_idx on public.doctors (hospital_id, sort_order)
  where is_active and deleted_at is null;

alter table public.departments
  add column head_doctor_id uuid,
  add constraint departments_head_doctor_fk foreign key (head_doctor_id, hospital_id)
    references public.doctors (id, hospital_id) on delete set null (head_doctor_id);
create index departments_public_list_idx on public.departments (hospital_id, sort_order)
  where is_active and deleted_at is null;

create table public.doctor_schedules (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  doctor_id uuid not null,
  day_of_week smallint not null check (day_of_week between 1 and 7), -- 1 = Senin ... 7 = Minggu
  start_time time not null,
  end_time time not null,
  location text check (char_length(location) <= 200),
  notes text check (char_length(notes) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  foreign key (doctor_id, hospital_id)
    references public.doctors (id, hospital_id) on delete cascade
);
create index doctor_schedules_doctor_idx on public.doctor_schedules (hospital_id, doctor_id);

-- Data kredensial tidak ikut tabel publik: hanya admin tenant dan superadmin
create table public.doctor_credentials (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  doctor_id uuid not null,
  str_number text not null check (str_number ~ '^[0-9A-Za-z./ -]{3,50}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (doctor_id),
  foreign key (doctor_id, hospital_id)
    references public.doctors (id, hospital_id) on delete cascade
);

create table public.nurses (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  department_id uuid,
  full_name text not null check (char_length(full_name) between 2 and 200),
  position text check (char_length(position) <= 200),
  bio text check (char_length(bio) <= 3000),
  photo_path text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (department_id, hospital_id)
    references public.departments (id, hospital_id) on delete set null (department_id)
);
create index nurses_department_idx on public.nurses (hospital_id, department_id);
create index nurses_public_list_idx on public.nurses (hospital_id, sort_order)
  where is_active and deleted_at is null;

-- updated_at
do $$
declare t text;
begin
  foreach t in array array['departments','doctors','doctor_schedules','doctor_credentials','nurses'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- RLS aktif + akses dicabut, lalu dibuka minimum
alter table public.departments enable row level security;
alter table public.doctors enable row level security;
alter table public.doctor_schedules enable row level security;
alter table public.doctor_credentials enable row level security;
alter table public.nurses enable row level security;
revoke all on table public.departments, public.doctors, public.doctor_schedules,
  public.doctor_credentials, public.nurses from anon, authenticated;

grant select on public.departments, public.doctors, public.doctor_schedules, public.nurses
  to anon, authenticated;
grant select on public.doctor_credentials to authenticated;
grant insert, delete on public.departments, public.doctors, public.doctor_schedules,
  public.doctor_credentials, public.nurses to authenticated;
-- id, hospital_id, created_at tidak boleh diubah klien
grant update (slug, name, description, is_active, sort_order, deleted_at, head_doctor_id)
  on public.departments to authenticated;
grant update (department_id, slug, full_name, academic_title, specialization, bio, education,
  experience, photo_path, is_active, sort_order, deleted_at) on public.doctors to authenticated;
grant update (doctor_id, day_of_week, start_time, end_time, location, notes, is_active)
  on public.doctor_schedules to authenticated;
grant update (str_number) on public.doctor_credentials to authenticated;
grant update (department_id, full_name, position, bio, photo_path, is_active, sort_order, deleted_at)
  on public.nurses to authenticated;

-- Policy seragam untuk departments, doctors, nurses
do $$
declare t text;
begin
  foreach t in array array['departments','doctors','nurses'] loop
    execute format('create policy %I on public.%I for select to anon, authenticated
      using (is_active and deleted_at is null and public.is_hospital_public(hospital_id))',
      t || '_select_public', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_hospital_member(hospital_id))', t || '_select_member', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_superadmin())', t || '_select_superadmin', t);
    execute format('create policy %I on public.%I for insert to authenticated
      with check (public.is_superadmin() or public.is_hospital_admin(hospital_id))',
      t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
      using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
      with check (public.is_superadmin() or public.is_hospital_admin(hospital_id))',
      t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
      using (public.is_superadmin() or public.is_hospital_admin(hospital_id))',
      t || '_delete', t);
  end loop;
end $$;

-- doctor_schedules: publik hanya jika jadwal aktif dan dokternya tampil publik
create policy doctor_schedules_select_public on public.doctor_schedules
  for select to anon, authenticated
  using (
    is_active
    and exists (
      select 1 from public.doctors d
      where d.id = doctor_schedules.doctor_id
        and d.hospital_id = doctor_schedules.hospital_id
        and d.is_active and d.deleted_at is null
    )
    and public.is_hospital_public(hospital_id)
  );
create policy doctor_schedules_select_member on public.doctor_schedules
  for select to authenticated using (public.is_hospital_member(hospital_id));
create policy doctor_schedules_select_superadmin on public.doctor_schedules
  for select to authenticated using (public.is_superadmin());
create policy doctor_schedules_insert on public.doctor_schedules
  for insert to authenticated
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy doctor_schedules_update on public.doctor_schedules
  for update to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy doctor_schedules_delete on public.doctor_schedules
  for delete to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id));

-- doctor_credentials: admin tenant dan superadmin saja
create policy doctor_credentials_select on public.doctor_credentials
  for select to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy doctor_credentials_insert on public.doctor_credentials
  for insert to authenticated
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy doctor_credentials_update on public.doctor_credentials
  for update to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy doctor_credentials_delete on public.doctor_credentials
  for delete to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id));
