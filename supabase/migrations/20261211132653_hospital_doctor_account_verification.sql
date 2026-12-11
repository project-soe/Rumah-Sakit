-- Phase 10E-1: verified doctor-to-staff account binding.
-- Clinical permissions are effective only while the linked doctor account is verified.

create table public.hospital_doctor_accounts (
  hospital_id uuid not null,
  doctor_id uuid not null,
  user_id uuid not null,
  verification_status text not null default 'verified'
    check (verification_status in ('verified', 'revoked')),
  verification_method text not null
    check (verification_method in ('str_document_reviewed', 'official_registry_checked')),
  verified_by uuid not null references auth.users(id) on delete restrict,
  verified_at timestamptz not null default now(),
  revoked_by uuid references auth.users(id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (hospital_id, doctor_id),
  unique (hospital_id, user_id),
  foreign key (doctor_id, hospital_id)
    references public.doctors(id, hospital_id) on delete cascade,
  foreign key (hospital_id, user_id)
    references public.hospital_members(hospital_id, user_id) on delete cascade,
  check (
    (verification_status = 'verified' and revoked_by is null and revoked_at is null)
    or
    (verification_status = 'revoked' and revoked_by is not null and revoked_at is not null)
  )
);

create index hospital_doctor_accounts_user_idx
  on public.hospital_doctor_accounts (hospital_id, user_id, verification_status);

alter table public.hospital_doctor_accounts enable row level security;
revoke all on table public.hospital_doctor_accounts from public, anon, authenticated;
grant select on table public.hospital_doctor_accounts to authenticated;

create policy hospital_doctor_accounts_select_admin_or_self
  on public.hospital_doctor_accounts
  for select to authenticated
  using (
    public.is_hospital_admin(hospital_id)
    or user_id = (select auth.uid())
  );

create table private.hospital_doctor_account_audit (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  doctor_id uuid not null,
  user_id uuid not null,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('verified', 'revoked')),
  verification_method text,
  created_at timestamptz not null default now(),
  check (
    (action = 'verified' and verification_method in ('str_document_reviewed', 'official_registry_checked'))
    or
    (action = 'revoked' and verification_method is null)
  )
);

alter table private.hospital_doctor_account_audit enable row level security;
revoke all on table private.hospital_doctor_account_audit from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

create or replace function public.verify_hospital_doctor_account(
  p_hospital_id uuid,
  p_doctor_id uuid,
  p_user_id uuid,
  p_verification_method text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null
     or not public.is_hospital_admin(p_hospital_id)
     or public.is_superadmin() then
    raise exception 'Only a hospital administrator may verify a doctor account'
      using errcode = '42501';
  end if;

  if p_verification_method not in ('str_document_reviewed', 'official_registry_checked') then
    raise exception 'Unsupported verification method' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user_id and ur.role = 'superadmin'
  ) then
    raise exception 'Superadmin accounts cannot be linked to clinical access'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.hospital_members hm
    join public.profiles p on p.id = hm.user_id
    join public.hospitals h on h.id = hm.hospital_id
    where hm.hospital_id = p_hospital_id
      and hm.user_id = p_user_id
      and hm.role = 'hospital_staff'
      and hm.is_active
      and p.is_active
      and h.status = 'active'
      and h.deleted_at is null
  ) then
    raise exception 'Target must be an active staff member of this hospital'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.doctors d
    join public.doctor_credentials dc
      on dc.doctor_id = d.id and dc.hospital_id = d.hospital_id
    where d.id = p_doctor_id
      and d.hospital_id = p_hospital_id
      and d.is_active
      and d.deleted_at is null
      and length(trim(dc.str_number)) >= 3
  ) then
    raise exception 'Doctor must be active and have a recorded STR credential'
      using errcode = '22023';
  end if;

  insert into public.hospital_doctor_accounts (
    hospital_id, doctor_id, user_id, verification_status,
    verification_method, verified_by, verified_at, revoked_by, revoked_at, updated_at
  )
  values (
    p_hospital_id, p_doctor_id, p_user_id, 'verified',
    p_verification_method, v_actor, now(), null, null, now()
  )
  on conflict (hospital_id, doctor_id)
  do update set
    user_id = excluded.user_id,
    verification_status = 'verified',
    verification_method = excluded.verification_method,
    verified_by = excluded.verified_by,
    verified_at = now(),
    revoked_by = null,
    revoked_at = null,
    updated_at = now();

  insert into public.hospital_member_permissions (
    hospital_id, user_id, permission_code, granted_by
  )
  values
    (p_hospital_id, p_user_id, 'patient.identity.read', v_actor),
    (p_hospital_id, p_user_id, 'clinical.records.read', v_actor),
    (p_hospital_id, p_user_id, 'clinical.records.write', v_actor)
  on conflict (hospital_id, user_id, permission_code) do nothing;

  insert into private.hospital_doctor_account_audit (
    hospital_id, doctor_id, user_id, actor_user_id, action, verification_method
  )
  values (p_hospital_id, p_doctor_id, p_user_id, v_actor, 'verified', p_verification_method);
end;
$function$;

revoke all on function public.verify_hospital_doctor_account(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.verify_hospital_doctor_account(uuid, uuid, uuid, text) to authenticated;

create or replace function public.revoke_hospital_doctor_account(
  p_hospital_id uuid,
  p_doctor_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_user_id uuid;
begin
  if v_actor is null
     or not public.is_hospital_admin(p_hospital_id)
     or public.is_superadmin() then
    raise exception 'Only a hospital administrator may revoke a doctor account'
      using errcode = '42501';
  end if;

  update public.hospital_doctor_accounts
     set verification_status = 'revoked',
         revoked_by = v_actor,
         revoked_at = now(),
         updated_at = now()
   where hospital_id = p_hospital_id
     and doctor_id = p_doctor_id
     and verification_status = 'verified'
  returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'Verified doctor account not found' using errcode = 'P0002';
  end if;

  delete from public.hospital_member_permissions
   where hospital_id = p_hospital_id
     and user_id = v_user_id
     and permission_code in ('patient.identity.read', 'clinical.records.read', 'clinical.records.write');

  insert into private.hospital_doctor_account_audit (
    hospital_id, doctor_id, user_id, actor_user_id, action, verification_method
  )
  values (p_hospital_id, p_doctor_id, v_user_id, v_actor, 'revoked', null);
end;
$function$;

revoke all on function public.revoke_hospital_doctor_account(uuid, uuid) from public, anon;
grant execute on function public.revoke_hospital_doctor_account(uuid, uuid) to authenticated;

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
        and (
          required_permission not in ('clinical.records.read', 'clinical.records.write')
          or (
            hm.role = 'hospital_staff'
            and not public.is_superadmin()
            and exists (
              select 1
              from public.hospital_doctor_accounts da
              join public.doctors d
                on d.id = da.doctor_id
               and d.hospital_id = da.hospital_id
              where da.hospital_id = target_hospital_id
                and da.user_id = (select auth.uid())
                and da.verification_status = 'verified'
                and d.is_active
                and d.deleted_at is null
            )
          )
        )
    );
$function$;

revoke all on function public.has_hospital_permission(uuid, text) from public, anon;
grant execute on function public.has_hospital_permission(uuid, text) to authenticated;

comment on table public.hospital_doctor_accounts is
  'Verified binding between an active hospital staff account and a doctor profile. Clinical permissions are effective only while this binding is verified.';
comment on function public.verify_hospital_doctor_account(uuid, uuid, uuid, text) is
  'Hospital-admin-only attestation after external STR/registry review. Creates explicit identity-read and clinical permissions.';
comment on function public.revoke_hospital_doctor_account(uuid, uuid) is
  'Revokes verified doctor binding and clinical permissions for the linked staff account.';
comment on function public.has_hospital_permission(uuid, text) is
  'Checks explicit tenant permissions; clinical permissions additionally require an active verified doctor account and never grant Superadmin bypass.';
