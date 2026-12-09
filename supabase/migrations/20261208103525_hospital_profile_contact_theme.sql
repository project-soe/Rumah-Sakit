-- Migration: hospital_profiles, hospital_contacts, hospital_themes (1 baris per tenant)
-- Akses baca publik hanya untuk tenant aktif. Tulis: Hospital Admin tenant sendiri atau Superadmin.

-- Helper: apakah tenant aktif dan belum dihapus (dipakai policy baca publik)
create or replace function public.is_hospital_public(target_hospital_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.hospitals h
    where h.id = target_hospital_id and h.status = 'active' and h.deleted_at is null
  );
$$;
revoke execute on function public.is_hospital_public(uuid) from public;
grant execute on function public.is_hospital_public(uuid) to anon, authenticated;

-- ===== hospital_profiles =====
create table public.hospital_profiles (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null unique references public.hospitals (id) on delete cascade,
  display_name text check (char_length(display_name) between 2 and 200),
  tagline text check (char_length(tagline) <= 200),
  description text check (char_length(description) <= 5000),
  history text check (char_length(history) <= 20000),
  vision text check (char_length(vision) <= 2000),
  mission text check (char_length(mission) <= 5000),
  core_values jsonb not null default '[]'::jsonb check (jsonb_typeof(core_values) = 'array'),
  accreditation text check (char_length(accreditation) <= 500),
  director_name text check (char_length(director_name) <= 200),
  website_url text check (website_url ~ '^https?://'),
  established_year int check (established_year between 1800 and 2100),
  logo_path text,
  favicon_path text,
  main_photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ===== hospital_contacts =====
create table public.hospital_contacts (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null unique references public.hospitals (id) on delete cascade,
  address text check (char_length(address) <= 500),
  city text check (char_length(city) <= 100),
  province text check (char_length(province) <= 100),
  postal_code text check (postal_code ~ '^[0-9A-Za-z -]{3,12}$'),
  phone text check (phone ~ '^[0-9+() -]{5,30}$'),
  whatsapp text check (whatsapp ~ '^[0-9+() -]{5,30}$'),
  email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  google_maps_url text check (google_maps_url ~ '^https://'),
  emergency_phone text check (emergency_phone ~ '^[0-9+() -]{3,30}$'),
  emergency_info text check (char_length(emergency_info) <= 1000),
  social_links jsonb not null default '{}'::jsonb check (jsonb_typeof(social_links) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ===== hospital_themes =====
create table public.hospital_themes (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null unique references public.hospitals (id) on delete cascade,
  primary_color text not null default '#0B63CE' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text not null default '#0B1F3A' check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text not null default '#06B6D4' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  font_heading text check (font_heading ~ '^[A-Za-z0-9 ]{2,50}$'),
  font_body text check (font_body ~ '^[A-Za-z0-9 ]{2,50}$'),
  border_radius text not null default 'md' check (border_radius in ('none', 'sm', 'md', 'lg', 'xl')),
  layout text not null default 'default' check (layout in ('default', 'compact', 'wide')),
  color_mode text not null default 'light' check (color_mode in ('light', 'dark', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_updated_at before update on public.hospital_profiles
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.hospital_contacts
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.hospital_themes
  for each row execute function public.set_updated_at();

-- RLS aktif, akses dicabut lalu dibuka minimum
alter table public.hospital_profiles enable row level security;
alter table public.hospital_contacts enable row level security;
alter table public.hospital_themes enable row level security;
revoke all on table public.hospital_profiles, public.hospital_contacts, public.hospital_themes
  from anon, authenticated;

grant select on public.hospital_profiles, public.hospital_contacts, public.hospital_themes
  to anon, authenticated;
grant insert, delete on public.hospital_profiles, public.hospital_contacts, public.hospital_themes
  to authenticated;
-- hospital_id, id, created_at sengaja tidak boleh diubah klien
grant update (display_name, tagline, description, history, vision, mission, core_values,
  accreditation, director_name, website_url, established_year, logo_path, favicon_path,
  main_photo_path) on public.hospital_profiles to authenticated;
grant update (address, city, province, postal_code, phone, whatsapp, email, google_maps_url,
  emergency_phone, emergency_info, social_links) on public.hospital_contacts to authenticated;
grant update (primary_color, secondary_color, accent_color, font_heading, font_body,
  border_radius, layout, color_mode) on public.hospital_themes to authenticated;

-- ===== policies: hospital_profiles =====
create policy hospital_profiles_select_public on public.hospital_profiles
  for select to anon, authenticated using (public.is_hospital_public(hospital_id));
create policy hospital_profiles_select_superadmin on public.hospital_profiles
  for select to authenticated using (public.is_superadmin());
create policy hospital_profiles_insert on public.hospital_profiles
  for insert to authenticated
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy hospital_profiles_update on public.hospital_profiles
  for update to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy hospital_profiles_delete on public.hospital_profiles
  for delete to authenticated using (public.is_superadmin());

-- ===== policies: hospital_contacts =====
create policy hospital_contacts_select_public on public.hospital_contacts
  for select to anon, authenticated using (public.is_hospital_public(hospital_id));
create policy hospital_contacts_select_superadmin on public.hospital_contacts
  for select to authenticated using (public.is_superadmin());
create policy hospital_contacts_insert on public.hospital_contacts
  for insert to authenticated
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy hospital_contacts_update on public.hospital_contacts
  for update to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy hospital_contacts_delete on public.hospital_contacts
  for delete to authenticated using (public.is_superadmin());

-- ===== policies: hospital_themes =====
create policy hospital_themes_select_public on public.hospital_themes
  for select to anon, authenticated using (public.is_hospital_public(hospital_id));
create policy hospital_themes_select_superadmin on public.hospital_themes
  for select to authenticated using (public.is_superadmin());
create policy hospital_themes_insert on public.hospital_themes
  for insert to authenticated
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy hospital_themes_update on public.hospital_themes
  for update to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
  with check (public.is_superadmin() or public.is_hospital_admin(hospital_id));
create policy hospital_themes_delete on public.hospital_themes
  for delete to authenticated using (public.is_superadmin());
