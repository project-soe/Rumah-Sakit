-- Migration: subscription_plans, tenant_subscriptions, invitations
-- + penegakan batas paket (anggota, dokter, storage, custom domain) di database.
-- Nilai batas paket adalah default awal, dapat diubah Superadmin. Harga belum ditetapkan (null).

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,30}$'),
  name text not null check (char_length(name) between 2 and 100),
  description text check (char_length(description) <= 1000),
  price_monthly_idr int check (price_monthly_idr >= 0),
  storage_mb int check (storage_mb > 0),     -- null = tanpa batas
  max_members int check (max_members > 0),   -- null = tanpa batas
  max_doctors int check (max_doctors > 0),   -- null = tanpa batas
  features jsonb not null default '{}'::jsonb
    check (jsonb_typeof(features) = 'object' and octet_length(features::text) <= 5000),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.subscription_plans (code, name, description, storage_mb, max_members, max_doctors, features, sort_order)
values
  ('free', 'Free', 'Paket awal', 100, 3, 10, '{"custom_domain": false}', 1),
  ('basic', 'Basic', 'Paket dasar', 1024, 10, 50, '{"custom_domain": false}', 2),
  ('professional', 'Professional', 'Paket profesional', 5120, 30, 200, '{"custom_domain": true}', 3),
  ('enterprise', 'Enterprise', 'Paket enterprise', null, null, null, '{"custom_domain": true}', 4);

create table public.tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id) on delete restrict,
  status text not null default 'active'
    check (status in ('trialing', 'active', 'past_due', 'cancelled', 'expired')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  cancelled_at timestamptz,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
-- Satu langganan berjalan per tenant
create unique index tenant_subscriptions_current_key on public.tenant_subscriptions (hospital_id)
  where status in ('trialing', 'active', 'past_due');
create index tenant_subscriptions_plan_idx on public.tenant_subscriptions (plan_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  role text not null check (role in ('hospital_admin', 'hospital_staff')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid default auth.uid() references public.profiles (id) on delete set null,
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '30 days')
);
create unique index invitations_pending_email_key on public.invitations (hospital_id, email)
  where status = 'pending';
create index invitations_hospital_idx on public.invitations (hospital_id, created_at desc);

-- updated_at + audit
create trigger set_updated_at before update on public.subscription_plans
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.tenant_subscriptions
  for each row execute function public.set_updated_at();
create trigger audit_row_change after insert or update or delete on public.subscription_plans
  for each row execute function public.audit_row_change();
create trigger audit_row_change after insert or update or delete on public.tenant_subscriptions
  for each row execute function public.audit_row_change();
create trigger audit_row_change after insert or update or delete on public.invitations
  for each row execute function public.audit_row_change('token_hash');

-- ===== Paket efektif tenant =====
create or replace function public.effective_plan(p_hospital_id uuid)
returns public.subscription_plans
language sql stable security definer
set search_path = ''
as $$
  select p.*
  from public.subscription_plans p
  where p.id = coalesce(
    (select s.plan_id from public.tenant_subscriptions s
      where s.hospital_id = p_hospital_id
        and s.status in ('trialing', 'active', 'past_due')
        and s.starts_at <= now()
        and (s.ends_at is null or s.ends_at > now())
      order by s.starts_at desc limit 1),
    (select f.id from public.subscription_plans f where f.code = 'free')
  );
$$;
revoke execute on function public.effective_plan(uuid) from public, anon, authenticated;

-- Tenant baru otomatis mendapat paket Free
create or replace function public.create_default_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tenant_subscriptions (hospital_id, plan_id, status)
  select new.id, f.id, 'active' from public.subscription_plans f where f.code = 'free';
  return null;
end;
$$;
revoke execute on function public.create_default_subscription() from public, anon, authenticated;
create trigger create_default_subscription after insert on public.hospitals
  for each row execute function public.create_default_subscription();

insert into public.tenant_subscriptions (hospital_id, plan_id, status)
select h.id, f.id, 'active'
from public.hospitals h
cross join (select id from public.subscription_plans where code = 'free') f
where not exists (select 1 from public.tenant_subscriptions s where s.hospital_id = h.id);

-- ===== Penegakan batas paket =====
create or replace function public.enforce_plan_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.subscription_plans;
  v_new_counted boolean;
  v_old_counted boolean := false;
  used bigint;
begin
  if tg_table_name = 'hospital_members' then
    v_new_counted := new.is_active;
    if tg_op = 'UPDATE' then v_old_counted := old.is_active; end if;
  else
    v_new_counted := new.deleted_at is null;
    if tg_op = 'UPDATE' then v_old_counted := old.deleted_at is null; end if;
  end if;
  if not v_new_counted or v_old_counted then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.hospital_id::text, 0));
  p := public.effective_plan(new.hospital_id);
  if p.id is null then
    raise exception 'paket tenant tidak ditemukan';
  end if;

  if tg_table_name = 'hospital_members' then
    if p.max_members is not null then
      select count(*) into used from public.hospital_members
        where hospital_id = new.hospital_id and is_active;
      if used >= p.max_members then
        raise exception 'batas anggota paket % tercapai (%)', p.code, p.max_members;
      end if;
    end if;
  elsif tg_table_name = 'doctors' then
    if p.max_doctors is not null then
      select count(*) into used from public.doctors
        where hospital_id = new.hospital_id and deleted_at is null;
      if used >= p.max_doctors then
        raise exception 'batas dokter paket % tercapai (%)', p.code, p.max_doctors;
      end if;
    end if;
  elsif tg_table_name = 'media_assets' then
    if p.storage_mb is not null then
      select coalesce(sum(size_bytes), 0) into used from public.media_assets
        where hospital_id = new.hospital_id and deleted_at is null;
      if used + new.size_bytes > p.storage_mb::bigint * 1048576 then
        raise exception 'kuota storage paket % tercapai (% MB)', p.code, p.storage_mb;
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_plan_limits() from public, anon, authenticated;
create trigger enforce_plan_limits before insert or update on public.hospital_members
  for each row execute function public.enforce_plan_limits();
create trigger enforce_plan_limits before insert or update on public.doctors
  for each row execute function public.enforce_plan_limits();
create trigger enforce_plan_limits before insert or update on public.media_assets
  for each row execute function public.enforce_plan_limits();

-- Custom domain hanya untuk paket yang mengizinkan
create or replace function public.enforce_plan_features()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.subscription_plans;
begin
  if new.custom_domain is not null
     and (tg_op = 'INSERT' or old.custom_domain is distinct from new.custom_domain) then
    p := public.effective_plan(new.id);
    if not coalesce((p.features ->> 'custom_domain')::boolean, false) then
      raise exception 'paket % tidak mendukung custom domain', p.code;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_plan_features() from public, anon, authenticated;
create trigger enforce_plan_features before insert or update on public.hospitals
  for each row execute function public.enforce_plan_features();

-- ===== Penggunaan dan batas (untuk dashboard) =====
create or replace function public.tenant_usage(p_hospital_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  p public.subscription_plans;
begin
  if not (public.is_superadmin() or public.is_hospital_admin(p_hospital_id)) then
    raise exception 'tidak berwenang';
  end if;
  p := public.effective_plan(p_hospital_id);
  return jsonb_build_object(
    'plan', p.code,
    'members', jsonb_build_object(
      'used', (select count(*) from public.hospital_members where hospital_id = p_hospital_id and is_active),
      'limit', p.max_members),
    'doctors', jsonb_build_object(
      'used', (select count(*) from public.doctors where hospital_id = p_hospital_id and deleted_at is null),
      'limit', p.max_doctors),
    'storage_bytes', jsonb_build_object(
      'used', (select coalesce(sum(size_bytes), 0) from public.media_assets where hospital_id = p_hospital_id and deleted_at is null),
      'limit', case when p.storage_mb is null then null else p.storage_mb::bigint * 1048576 end),
    'features', p.features
  );
end;
$$;
revoke execute on function public.tenant_usage(uuid) from public, anon;
grant execute on function public.tenant_usage(uuid) to authenticated;

-- ===== Undangan: dibuat dan diterima hanya lewat fungsi =====
create or replace function public.create_invitation(
  p_hospital_id uuid,
  p_email text,
  p_role text,
  p_valid_days int default 7
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token text;
  v_id uuid;
  v_exp timestamptz;
begin
  if v_actor is null then
    raise exception 'tidak terautentikasi';
  end if;
  if p_role is null or p_role not in ('hospital_admin', 'hospital_staff') then
    raise exception 'role tidak valid';
  end if;
  if not (public.is_superadmin() or (public.is_hospital_admin(p_hospital_id) and p_role = 'hospital_staff')) then
    raise exception 'tidak berwenang membuat undangan ini';
  end if;
  if p_valid_days is null or p_valid_days not between 1 and 30 then
    raise exception 'masa berlaku harus 1 sampai 30 hari';
  end if;
  if not public.is_hospital_public(p_hospital_id) then
    raise exception 'tenant tidak aktif';
  end if;
  if (select count(*) from public.invitations where hospital_id = p_hospital_id and status = 'pending') >= 50 then
    raise exception 'terlalu banyak undangan tertunda';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_exp := now() + make_interval(days => p_valid_days);
  insert into public.invitations (hospital_id, email, role, token_hash, invited_by, expires_at)
  values (p_hospital_id, v_email, p_role, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_actor, v_exp)
  returning id into v_id;

  return jsonb_build_object('invitation_id', v_id, 'token', v_token, 'expires_at', v_exp);
end;
$$;
revoke execute on function public.create_invitation(uuid, text, text, int) from public, anon;
grant execute on function public.create_invitation(uuid, text, text, int) to authenticated;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_email text;
  v_confirmed timestamptz;
  v_inv public.invitations;
begin
  if v_actor is null then
    raise exception 'tidak terautentikasi';
  end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed
    from auth.users u where u.id = v_actor;

  select * into v_inv from public.invitations
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    for update;

  -- Pesan sengaja seragam agar tidak membocorkan alasan penolakan
  if v_inv.id is null
     or v_inv.status <> 'pending'
     or v_inv.expires_at <= now()
     or v_confirmed is null
     or v_email is distinct from v_inv.email
     or not public.is_hospital_public(v_inv.hospital_id)
     or not exists (select 1 from public.profiles p where p.id = v_actor and p.is_active) then
    raise exception 'undangan tidak valid atau kedaluwarsa';
  end if;

  insert into public.hospital_members (hospital_id, user_id, role)
  values (v_inv.hospital_id, v_actor, v_inv.role);

  update public.invitations
    set status = 'accepted', accepted_by = v_actor, accepted_at = now()
    where id = v_inv.id;
  return v_inv.hospital_id;
end;
$$;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;

-- ===== RLS =====
alter table public.subscription_plans enable row level security;
alter table public.tenant_subscriptions enable row level security;
alter table public.invitations enable row level security;
revoke all on table public.subscription_plans, public.tenant_subscriptions, public.invitations
  from anon, authenticated;

grant select on public.subscription_plans to anon, authenticated;
grant insert, delete on public.subscription_plans to authenticated;
grant update (name, description, price_monthly_idr, storage_mb, max_members, max_doctors, features,
  is_active, sort_order) on public.subscription_plans to authenticated;

grant select, insert, delete on public.tenant_subscriptions to authenticated;
grant update (plan_id, status, starts_at, ends_at, cancelled_at, notes)
  on public.tenant_subscriptions to authenticated;

-- token_hash tidak pernah dapat dibaca klien
grant select (id, hospital_id, email, role, status, invited_by, accepted_by, accepted_at, expires_at, created_at)
  on public.invitations to authenticated;
grant update (status) on public.invitations to authenticated;

create policy plans_select_active on public.subscription_plans
  for select to anon, authenticated using (is_active);
create policy plans_select_superadmin on public.subscription_plans
  for select to authenticated using (public.is_superadmin());
create policy plans_insert on public.subscription_plans
  for insert to authenticated with check (public.is_superadmin());
create policy plans_update on public.subscription_plans
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());
create policy plans_delete on public.subscription_plans
  for delete to authenticated using (public.is_superadmin());

create policy subscriptions_select_admin on public.tenant_subscriptions
  for select to authenticated using (public.is_hospital_admin(hospital_id));
create policy subscriptions_select_superadmin on public.tenant_subscriptions
  for select to authenticated using (public.is_superadmin());
create policy subscriptions_insert on public.tenant_subscriptions
  for insert to authenticated with check (public.is_superadmin());
create policy subscriptions_update on public.tenant_subscriptions
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());
create policy subscriptions_delete on public.tenant_subscriptions
  for delete to authenticated using (public.is_superadmin());

create policy invitations_select on public.invitations
  for select to authenticated
  using (public.is_superadmin() or public.is_hospital_admin(hospital_id));
-- Undangan hanya dapat dicabut (pending -> revoked) oleh admin tenant atau superadmin
create policy invitations_revoke on public.invitations
  for update to authenticated
  using (status = 'pending' and (public.is_superadmin() or public.is_hospital_admin(hospital_id)))
  with check (status = 'revoked');
