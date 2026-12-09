-- Migration: core tables (profiles, hospitals, user_roles, hospital_members, platform_settings)
-- RLS diaktifkan di sini. Akses dibuka eksplisit di migration RLS berikutnya.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- profiles: 1 baris per user auth
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- hospitals: tenant
create table public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  slug text not null,
  status text not null default 'active'
    check (status in ('active', 'inactive', 'suspended')),
  custom_domain text,
  registered_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hospitals_slug_format
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 63),
  constraint hospitals_slug_not_reserved
    check (slug <> all (array[
      'admin', 'superadmin', 'login', 'logout', 'auth', 'api', 'dashboard',
      'assets', 'static', 'public', 'app', 'www', 'docs', 'reset-password',
      'forgot-password', '404'
    ]))
);
create unique index hospitals_slug_key on public.hospitals (slug);
create unique index hospitals_custom_domain_key
  on public.hospitals (lower(custom_domain)) where custom_domain is not null;
create index hospitals_status_idx on public.hospitals (status) where deleted_at is null;

-- user_roles: role global (hanya diubah lewat SQL/Edge Function, bukan klien)
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('superadmin')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- hospital_members: keanggotaan user pada tenant
create table public.hospital_members (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('hospital_admin', 'hospital_staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, user_id)
);
create index hospital_members_user_idx on public.hospital_members (user_id);

-- platform_settings: konfigurasi global
create table public.platform_settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at triggers
create trigger set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.hospitals
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.hospital_members
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- Buat profil otomatis saat user baru mendaftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill untuk user yang sudah ada
insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

-- Secure by default: RLS aktif, tanpa policy = semua ditolak
alter table public.profiles enable row level security;
alter table public.hospitals enable row level security;
alter table public.user_roles enable row level security;
alter table public.hospital_members enable row level security;
alter table public.platform_settings enable row level security;

revoke all on table
  public.profiles, public.hospitals, public.user_roles,
  public.hospital_members, public.platform_settings
from anon, authenticated;
