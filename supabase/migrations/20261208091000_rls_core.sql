-- Migration: helper functions, grants, and RLS policies for core tables.

-- ===== Helper functions =====
create or replace function public.is_superadmin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = (select auth.uid())
      and r.role = 'superadmin'
      and p.is_active
  );
$$;

create or replace function public.is_hospital_member(target_hospital_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hospital_members m
    join public.profiles p on p.id = m.user_id
    join public.hospitals h on h.id = m.hospital_id
    where m.hospital_id = target_hospital_id
      and m.user_id = (select auth.uid())
      and m.is_active
      and p.is_active
      and h.status = 'active'
      and h.deleted_at is null
  );
$$;

create or replace function public.is_hospital_admin(target_hospital_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hospital_members m
    join public.profiles p on p.id = m.user_id
    join public.hospitals h on h.id = m.hospital_id
    where m.hospital_id = target_hospital_id
      and m.user_id = (select auth.uid())
      and m.role = 'hospital_admin'
      and m.is_active
      and p.is_active
      and h.status = 'active'
      and h.deleted_at is null
  );
$$;

-- Apakah caller adalah admin di salah satu rumah sakit tempat target_user menjadi anggota
create or replace function public.is_admin_of_user(target_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hospital_members tm
    where tm.user_id = target_user_id
      and public.is_hospital_admin(tm.hospital_id)
  );
$$;

revoke execute on function
  public.is_superadmin(),
  public.is_hospital_member(uuid),
  public.is_hospital_admin(uuid),
  public.is_admin_of_user(uuid)
from public, anon;
grant execute on function
  public.is_superadmin(),
  public.is_hospital_member(uuid),
  public.is_hospital_admin(uuid),
  public.is_admin_of_user(uuid)
to authenticated;

-- ===== Grants minimum (RLS tetap berlaku di atasnya) =====
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

grant select (id, name, slug, status, custom_domain) on public.hospitals to anon;
grant select on public.hospitals to authenticated;
grant insert, update, delete on public.hospitals to authenticated;

grant select on public.user_roles to authenticated;

grant select, insert, delete on public.hospital_members to authenticated;
grant update (role, is_active) on public.hospital_members to authenticated;

grant select on public.platform_settings to anon, authenticated;
grant insert, update, delete on public.platform_settings to authenticated;

-- ===== profiles =====
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_select_superadmin on public.profiles
  for select to authenticated
  using (public.is_superadmin());
create policy profiles_select_hospital_admin on public.profiles
  for select to authenticated
  using (public.is_admin_of_user(id));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ===== hospitals =====
create policy hospitals_select_public_active on public.hospitals
  for select to anon, authenticated
  using (status = 'active' and deleted_at is null);
create policy hospitals_select_member on public.hospitals
  for select to authenticated
  using (public.is_hospital_member(id));
create policy hospitals_select_superadmin on public.hospitals
  for select to authenticated
  using (public.is_superadmin());
create policy hospitals_insert_superadmin on public.hospitals
  for insert to authenticated
  with check (public.is_superadmin());
create policy hospitals_update_superadmin on public.hospitals
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());
create policy hospitals_delete_superadmin on public.hospitals
  for delete to authenticated
  using (public.is_superadmin());

-- ===== user_roles (hanya baca; tulis lewat SQL/Edge Function) =====
create policy user_roles_select_own on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_roles_select_superadmin on public.user_roles
  for select to authenticated
  using (public.is_superadmin());

-- ===== hospital_members =====
create policy members_select_own on public.hospital_members
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy members_select_admin on public.hospital_members
  for select to authenticated
  using (public.is_hospital_admin(hospital_id));
create policy members_select_superadmin on public.hospital_members
  for select to authenticated
  using (public.is_superadmin());

create policy members_insert on public.hospital_members
  for insert to authenticated
  with check (
    public.is_superadmin()
    or (public.is_hospital_admin(hospital_id) and role = 'hospital_staff')
  );
create policy members_update on public.hospital_members
  for update to authenticated
  using (
    public.is_superadmin()
    or (public.is_hospital_admin(hospital_id) and role = 'hospital_staff')
  )
  with check (
    public.is_superadmin()
    or (public.is_hospital_admin(hospital_id) and role = 'hospital_staff')
  );
create policy members_delete on public.hospital_members
  for delete to authenticated
  using (
    public.is_superadmin()
    or (public.is_hospital_admin(hospital_id) and role = 'hospital_staff')
  );

-- ===== platform_settings =====
create policy settings_select_public on public.platform_settings
  for select to anon, authenticated
  using (is_public);
create policy settings_select_superadmin on public.platform_settings
  for select to authenticated
  using (public.is_superadmin());
create policy settings_insert_superadmin on public.platform_settings
  for insert to authenticated
  with check (public.is_superadmin());
create policy settings_update_superadmin on public.platform_settings
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());
create policy settings_delete_superadmin on public.platform_settings
  for delete to authenticated
  using (public.is_superadmin());
