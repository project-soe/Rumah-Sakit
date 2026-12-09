-- Migration: audit_logs (append-only), trigger audit otomatis, fungsi write_audit_log
-- hospital_id/actor_id sengaja TANPA foreign key agar riwayat tetap ada saat tenant/user dihapus.
-- sensitivity 'clinical' disiapkan untuk modul rekam medis; tidak terbaca lewat policy standar.
-- CATATAN: daftar kolom yang disamarkan di bawah bergeser satu tabel. Diperbaiki di
-- 20261208096100_fix_audit_redaction_triggers.sql.

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid,
  actor_id uuid,
  actor_role text not null check (char_length(actor_role) <= 50),
  action text not null check (char_length(action) between 1 and 50),
  module text not null check (char_length(module) between 1 and 100),
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  reason text check (char_length(reason) <= 500),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 5000),
  sensitivity text not null default 'standard' check (sensitivity in ('standard', 'clinical')),
  created_at timestamptz not null default now()
);
create index audit_logs_hospital_idx on public.audit_logs (hospital_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_module_idx on public.audit_logs (module, created_at desc);

-- Append-only: blokir ubah/hapus/kosongkan, termasuk untuk role yang punya hak tabel
create or replace function public.audit_logs_block_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs bersifat append-only (% ditolak)', tg_op;
end;
$$;
create trigger audit_logs_no_update_delete before update or delete on public.audit_logs
  for each row execute function public.audit_logs_block_changes();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function public.audit_logs_block_changes();

alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;

create policy audit_logs_select_superadmin on public.audit_logs
  for select to authenticated
  using (public.is_superadmin() and sensitivity = 'standard');
create policy audit_logs_select_hospital_admin on public.audit_logs
  for select to authenticated
  using (hospital_id is not null and public.is_hospital_admin(hospital_id) and sensitivity = 'standard');

-- Trigger umum: mencatat insert/update/delete. Argumen trigger = daftar kolom yang disamarkan.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o jsonb;
  n jsonb;
  src jsonb;
  k text;
  v_redact text[] := coalesce(tg_argv, '{}'::text[]);
  d_old jsonb;
  d_new jsonb;
  v_action text;
  v_actor uuid := (select auth.uid());
  v_role text;
  v_hospital uuid;
  v_record uuid;
begin
  if tg_op = 'DELETE' then
    o := to_jsonb(old); v_action := 'delete'; src := o;
    select jsonb_object_agg(key, case when key = any (v_redact) then to_jsonb('[redacted]'::text) else value end)
      into d_old from jsonb_each(o);
  elsif tg_op = 'INSERT' then
    n := to_jsonb(new); v_action := 'insert'; src := n;
    select jsonb_object_agg(key, case when key = any (v_redact) then to_jsonb('[redacted]'::text) else value end)
      into d_new from jsonb_each(n);
  else
    o := to_jsonb(old); n := to_jsonb(new); v_action := 'update'; src := n;
    d_old := '{}'::jsonb; d_new := '{}'::jsonb;
    for k in select key from jsonb_each(n) where key <> 'updated_at' loop
      if (o -> k) is distinct from (n -> k) then
        d_old := d_old || jsonb_build_object(k, case when k = any (v_redact) then to_jsonb('[redacted]'::text) else o -> k end);
        d_new := d_new || jsonb_build_object(k, case when k = any (v_redact) then to_jsonb('[redacted]'::text) else n -> k end);
      end if;
    end loop;
    if d_new = '{}'::jsonb then
      return null; -- tidak ada perubahan bermakna (mis. hanya updated_at)
    end if;
  end if;

  if d_old is not null and octet_length(d_old::text) > 20000 then
    d_old := jsonb_build_object('_truncated', true);
  end if;
  if d_new is not null and octet_length(d_new::text) > 20000 then
    d_new := jsonb_build_object('_truncated', true);
  end if;

  v_hospital := coalesce(
    (src ->> 'hospital_id')::uuid,
    case when tg_table_name = 'hospitals' then (src ->> 'id')::uuid end
  );
  v_record := (src ->> 'id')::uuid;
  v_role := case
    when v_actor is null then 'system'
    when public.is_superadmin() then 'superadmin'
    else 'authenticated'
  end;

  insert into public.audit_logs (hospital_id, actor_id, actor_role, action, module, record_id, old_data, new_data)
  values (v_hospital, v_actor, v_role, v_action, tg_table_name, v_record, d_old, d_new);
  return null;
end;
$$;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

-- Pasang trigger audit pada tabel keamanan dan konten utama
do $$
declare
  r record;
begin
  for r in
    select * from unnest(
      array['hospitals', 'hospital_members', 'user_roles', 'hospital_profiles', 'hospital_contacts',
            'hospital_themes', 'departments', 'doctors', 'doctor_schedules', 'doctor_credentials',
            'nurses', 'hospital_rooms', 'hospital_room_operations', 'hospital_facilities',
            'hospital_services', 'hospital_operating_hours', 'news', 'gallery_albums',
            'gallery_images', 'testimonials', 'hospital_pages', 'homepage_sections'],
      array['', '', '', '', '', '', '', '', $a$'str_number'$a$, '', '', '', $a$'internal_notes'$a$,
            '', '', '', '', '', '', '', '', '']
    ) as x(tbl, redact)
  loop
    execute format(
      'create trigger audit_row_change after insert or update or delete on public.%I
       for each row execute function public.audit_row_change(%s)', r.tbl, r.redact);
  end loop;
end $$;

-- Peristiwa tingkat aplikasi (ekspor, akses, login). Aksi dibatasi daftar putih.
create or replace function public.write_audit_log(
  p_hospital_id uuid,
  p_action text,
  p_module text,
  p_record_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null then
    raise exception 'tidak terautentikasi';
  end if;
  if p_action <> all (array['export', 'view', 'login', 'logout', 'access_denied']) then
    raise exception 'aksi audit tidak diizinkan: %', p_action;
  end if;
  if p_hospital_id is null then
    if not public.is_superadmin() then
      raise exception 'hospital_id wajib diisi';
    end if;
  elsif not (public.is_hospital_member(p_hospital_id) or public.is_superadmin()) then
    raise exception 'bukan anggota tenant';
  end if;

  insert into public.audit_logs (hospital_id, actor_id, actor_role, action, module, record_id, metadata)
  values (
    p_hospital_id, v_actor,
    case when public.is_superadmin() then 'superadmin' else 'authenticated' end,
    p_action, p_module, p_record_id, coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;
revoke execute on function public.write_audit_log(uuid, text, text, uuid, jsonb) from public, anon;
grant execute on function public.write_audit_log(uuid, text, text, uuid, jsonb) to authenticated;
