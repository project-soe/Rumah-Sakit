-- Phase 9B: explicit, tenant-scoped permissions for registration inbox access.
-- Hospital admins may delegate non-clinical registration permissions to other
-- active members, but are not automatically granted patient-data access.
-- Clinical permissions are intentionally excluded from this delegation path.

create table public.hospital_member_permissions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  user_id uuid not null,
  permission_code text not null check (permission_code in (
    'registration.read',
    'registration.manage',
    'patient.identity.read',
    'billing.read',
    'billing.manage',
    'clinical.records.read',
    'clinical.records.write'
  )),
  granted_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint hospital_member_permissions_member_fk
    foreign key (hospital_id, user_id)
    references public.hospital_members(hospital_id, user_id) on delete cascade,
  constraint hospital_member_permissions_grantor_fk
    foreign key (granted_by) references auth.users(id),
  constraint hospital_member_permissions_unique
    unique (hospital_id, user_id, permission_code)
);

create index hospital_member_permissions_user_lookup_idx
  on public.hospital_member_permissions (user_id, hospital_id, permission_code);

alter table public.hospital_member_permissions enable row level security;
revoke all on table public.hospital_member_permissions from public, anon, authenticated;
grant select, insert, delete on table public.hospital_member_permissions to authenticated;

create policy hospital_member_permissions_select_self
  on public.hospital_member_permissions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy hospital_member_permissions_select_admin
  on public.hospital_member_permissions
  for select to authenticated
  using (public.is_hospital_admin(hospital_id));

create policy hospital_member_permissions_insert_admin
  on public.hospital_member_permissions
  for insert to authenticated
  with check (
    public.is_hospital_admin(hospital_id)
    and granted_by = (select auth.uid())
    and user_id <> (select auth.uid())
    and permission_code not in ('clinical.records.read', 'clinical.records.write')
    and exists (
      select 1
      from public.hospital_members m
      join public.profiles p on p.id = m.user_id
      where m.hospital_id = hospital_member_permissions.hospital_id
        and m.user_id = hospital_member_permissions.user_id
        and m.is_active
        and p.is_active
    )
  );

create policy hospital_member_permissions_delete_admin
  on public.hospital_member_permissions
  for delete to authenticated
  using (
    public.is_hospital_admin(hospital_id)
    and permission_code not in ('clinical.records.read', 'clinical.records.write')
  );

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

revoke all on function public.has_hospital_permission(uuid, text) from public, anon;
grant execute on function public.has_hospital_permission(uuid, text) to authenticated;

-- Registration inbox access is explicit; neither hospital_admin nor
-- superadmin receives patient registration access implicitly.
grant select on table public.patient_registrations to authenticated;
grant update (status, updated_at) on table public.patient_registrations to authenticated;

create policy patient_registrations_select_permission
  on public.patient_registrations
  for select to authenticated
  using (
    public.has_hospital_permission(hospital_id, 'registration.read')
    or public.has_hospital_permission(hospital_id, 'registration.manage')
  );

create policy patient_registrations_update_permission
  on public.patient_registrations
  for update to authenticated
  using (public.has_hospital_permission(hospital_id, 'registration.manage'))
  with check (public.has_hospital_permission(hospital_id, 'registration.manage'));

comment on table public.hospital_member_permissions is
  'Izin granular per anggota dan tenant. Admin hanya dapat mendelegasikan izin non-klinis; akses klinis memerlukan alur otorisasi terpisah.';
comment on function public.has_hospital_permission(uuid, text) is
  'Pemeriksaan izin eksplisit anggota aktif pada tenant aktif. Tidak memberikan akses otomatis kepada hospital_admin atau superadmin.';
