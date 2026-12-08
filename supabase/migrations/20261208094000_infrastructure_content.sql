-- Migration: room_categories, hospital_rooms, hospital_room_operations, hospital_facilities,
-- hospital_services, hospital_operating_hours
-- Data kamar publik dipisah dari data operasional internal (hospital_room_operations).
-- Konten fasilitas/layanan memakai status draft/published.

create or replace function public.set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create table public.room_categories (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  name text not null check (char_length(name) between 2 and 100),
  description text check (char_length(description) <= 2000),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  unique (id, hospital_id)
);

-- Informasi kamar yang boleh tampil publik
create table public.hospital_rooms (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(name) between 2 and 200),
  description text check (char_length(description) <= 3000),
  building text check (char_length(building) <= 100),
  floor smallint check (floor between -5 and 100),
  capacity smallint not null default 1 check (capacity between 1 and 100),
  amenities jsonb not null default '[]'::jsonb check (jsonb_typeof(amenities) = 'array'),
  photo_path text,
  public_availability text not null default 'hidden'
    check (public_availability in ('available', 'limited', 'full', 'hidden')),
  is_active boolean not null default true,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, hospital_id),
  foreign key (category_id, hospital_id)
    references public.room_categories (id, hospital_id) on delete set null (category_id)
);
create index hospital_rooms_category_idx on public.hospital_rooms (hospital_id, category_id);
create index hospital_rooms_public_list_idx on public.hospital_rooms (hospital_id, sort_order)
  where is_active and deleted_at is null;

-- Data operasional internal: tidak pernah publik
create table public.hospital_room_operations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  room_id uuid not null unique,
  room_number text not null check (char_length(room_number) between 1 and 30),
  availability_status text not null default 'available'
    check (availability_status in ('available', 'occupied', 'cleaning', 'maintenance', 'reserved')),
  internal_notes text check (char_length(internal_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, room_number),
  foreign key (room_id, hospital_id)
    references public.hospital_rooms (id, hospital_id) on delete cascade
);

create table public.hospital_facilities (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  name text not null check (char_length(name) between 2 and 200),
  description text check (char_length(description) <= 5000),
  category text check (char_length(category) <= 100),
  location text check (char_length(location) <= 200),
  photo_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug)
);
create index hospital_facilities_public_list_idx on public.hospital_facilities (hospital_id, sort_order)
  where status = 'published' and deleted_at is null;

create table public.hospital_services (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  department_id uuid,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  name text not null check (char_length(name) between 2 and 200),
  description text check (char_length(description) <= 5000),
  icon text check (icon ~ '^[a-z0-9-]{1,50}$'),
  photo_path text,
  schedule_info text check (char_length(schedule_info) <= 1000),
  additional_info text check (char_length(additional_info) <= 3000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  foreign key (department_id, hospital_id)
    references public.departments (id, hospital_id) on delete set null (department_id)
);
create index hospital_services_department_idx on public.hospital_services (hospital_id, department_id);
create index hospital_services_public_list_idx on public.hospital_services (hospital_id, sort_order)
  where status = 'published' and deleted_at is null;

-- Jam operasional: regular (per hari) atau special (tanggal tertentu / hari libur)
create table public.hospital_operating_hours (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  scope text not null check (scope in ('regular', 'special')),
  day_of_week smallint check (day_of_week between 1 and 7), -- 1 = Senin ... 7 = Minggu
  special_date date,
  label text check (char_length(label) <= 100),
  is_closed boolean not null default false,
  is_24_hours boolean not null default false,
  open_time time,
  close_time time,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (scope = 'regular' and day_of_week is not null and special_date is null)
    or (scope = 'special' and special_date is not null and day_of_week is null)
  ),
  check (not (is_closed and is_24_hours)),
  check (is_closed or is_24_hours or (open_time is not null and close_time is not null and close_time > open_time))
);
create index hospital_operating_hours_idx on public.hospital_operating_hours (hospital_id, scope, day_of_week, special_date);

-- Triggers
do $$
declare t text;
begin
  foreach t in array array['room_categories','hospital_rooms','hospital_room_operations',
    'hospital_facilities','hospital_services','hospital_operating_hours'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
create trigger set_published_at before insert or update on public.hospital_facilities
  for each row execute function public.set_published_at();
create trigger set_published_at before insert or update on public.hospital_services
  for each row execute function public.set_published_at();

-- RLS aktif + akses dicabut, lalu dibuka minimum
alter table public.room_categories enable row level security;
alter table public.hospital_rooms enable row level security;
alter table public.hospital_room_operations enable row level security;
alter table public.hospital_facilities enable row level security;
alter table public.hospital_services enable row level security;
alter table public.hospital_operating_hours enable row level security;
revoke all on table public.room_categories, public.hospital_rooms, public.hospital_room_operations,
  public.hospital_facilities, public.hospital_services, public.hospital_operating_hours
  from anon, authenticated;

grant select on public.room_categories, public.hospital_rooms, public.hospital_facilities,
  public.hospital_services, public.hospital_operating_hours to anon, authenticated;
grant select on public.hospital_room_operations to authenticated;
grant insert, delete on public.room_categories, public.hospital_rooms, public.hospital_room_operations,
  public.hospital_facilities, public.hospital_services, public.hospital_operating_hours to authenticated;
-- id, hospital_id, created_at tidak boleh diubah klien
grant update (slug, name, description, is_active, sort_order) on public.room_categories to authenticated;
grant update (category_id, name, description, building, floor, capacity, amenities, photo_path,
  public_availability, is_active, sort_order, deleted_at) on public.hospital_rooms to authenticated;
grant update (room_number, availability_status, internal_notes)
  on public.hospital_room_operations to authenticated;
grant update (slug, name, description, category, location, photo_path, status, published_at,
  sort_order, deleted_at) on public.hospital_facilities to authenticated;
grant update (department_id, slug, name, description, icon, photo_path, schedule_info,
  additional_info, status, published_at, sort_order, deleted_at)
  on public.hospital_services to authenticated;
grant update (scope, day_of_week, special_date, label, is_closed, is_24_hours, open_time,
  close_time, notes) on public.hospital_operating_hours to authenticated;

-- Policy: tabel dengan baca publik (kondisi publik berbeda per tabel)
do $$
declare r record;
begin
  for r in
    select * from unnest(
      array['room_categories', 'hospital_rooms', 'hospital_facilities', 'hospital_services', 'hospital_operating_hours'],
      array['is_active', 'is_active and deleted_at is null', $c$status = 'published' and deleted_at is null$c$,
            $c$status = 'published' and deleted_at is null$c$, 'true']
    ) as x(tbl, cond)
  loop
    execute format('create policy %I on public.%I for select to anon, authenticated
      using ((%s) and public.is_hospital_public(hospital_id))', r.tbl || '_select_public', r.tbl, r.cond);
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_hospital_member(hospital_id))', r.tbl || '_select_member', r.tbl);
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_superadmin())', r.tbl || '_select_superadmin', r.tbl);
  end loop;
end $$;

-- Policy tulis seragam untuk semua tabel (termasuk hospital_room_operations)
do $$
declare t text;
begin
  foreach t in array array['room_categories','hospital_rooms','hospital_room_operations',
    'hospital_facilities','hospital_services','hospital_operating_hours'] loop
    execute format('create policy %I on public.%I for insert to authenticated
      with check (public.is_superadmin() or public.is_hospital_admin(hospital_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
      using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
      with check (public.is_superadmin() or public.is_hospital_admin(hospital_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
      using (public.is_superadmin() or public.is_hospital_admin(hospital_id))', t || '_delete', t);
  end loop;
end $$;

-- hospital_room_operations: internal, hanya anggota tenant dan superadmin yang boleh membaca
create policy hospital_room_operations_select_member on public.hospital_room_operations
  for select to authenticated using (public.is_hospital_member(hospital_id));
create policy hospital_room_operations_select_superadmin on public.hospital_room_operations
  for select to authenticated using (public.is_superadmin());
