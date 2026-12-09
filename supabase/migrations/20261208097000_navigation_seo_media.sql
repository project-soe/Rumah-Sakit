-- Migration: navigation_menus, navigation_items, hospital_seo, media_assets
-- + retrofit validasi namespace path pada tabel lama.

create table public.navigation_menus (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  location text not null check (location in ('header', 'footer')),
  name text not null check (char_length(name) between 2 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, location),
  unique (id, hospital_id)
);

create table public.navigation_items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  menu_id uuid not null,
  parent_id uuid,
  label text not null check (char_length(label) between 1 and 100),
  link_type text not null check (link_type in ('internal', 'external')),
  url text not null check (char_length(url) <= 500),
  open_in_new_tab boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, hospital_id),
  check (parent_id is null or parent_id <> id),
  -- internal: path relatif (bukan //host); external: wajib https
  check (
    (link_type = 'internal' and url ~ '^/[A-Za-z0-9/_#?=&.-]*$' and url not like '//%')
    or (link_type = 'external' and url ~ '^https://[^[:space:]<>"'']+$')
  ),
  foreign key (menu_id, hospital_id)
    references public.navigation_menus (id, hospital_id) on delete cascade,
  foreign key (parent_id, hospital_id)
    references public.navigation_items (id, hospital_id) on delete cascade
);
create index navigation_items_menu_idx on public.navigation_items (hospital_id, menu_id, sort_order);
create index navigation_items_parent_idx on public.navigation_items (hospital_id, parent_id);

-- Maksimal dua tingkat menu
create or replace function public.navigation_items_check_depth()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null then
    if exists (select 1 from public.navigation_items p where p.id = new.parent_id and p.parent_id is not null) then
      raise exception 'menu maksimal dua tingkat';
    end if;
    if exists (select 1 from public.navigation_items c where c.parent_id = new.id) then
      raise exception 'item yang memiliki submenu tidak boleh menjadi submenu';
    end if;
  end if;
  return new;
end;
$$;
create trigger check_depth before insert or update on public.navigation_items
  for each row execute function public.navigation_items_check_depth();

create table public.hospital_seo (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null unique references public.hospitals (id) on delete cascade,
  meta_title text check (char_length(meta_title) <= 70),
  meta_description text check (char_length(meta_description) <= 320),
  og_image_path text check (
    og_image_path is null
    or (char_length(og_image_path) <= 500
        and og_image_path like hospital_id::text || '/%'
        and og_image_path not like '%..%')
  ),
  canonical_base_url text check (canonical_base_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$'),
  robots_index boolean not null default true,
  robots_follow boolean not null default true,
  sitemap_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Registri file yang diunggah (kuota storage, audit). Bukan sumber tampilan publik.
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  bucket text not null default 'hospital-assets' check (bucket in ('hospital-assets')),
  path text not null check (
    char_length(path) <= 500
    and path like hospital_id::text || '/%'
    and path not like '%..%'
  ),
  kind text not null check (kind in (
    'logo', 'favicon', 'doctor', 'nurse', 'gallery', 'news', 'facility', 'service', 'room', 'seo', 'document', 'other'
  )),
  mime_type text not null check (mime_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf'
  )),
  size_bytes bigint not null check (size_bytes between 1 and 5242880),
  width int check (width between 1 and 20000),
  height int check (height between 1 and 20000),
  alt_text text check (char_length(alt_text) <= 300),
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (bucket, path)
);
create index media_assets_hospital_idx on public.media_assets (hospital_id, kind, created_at desc);

-- updated_at + audit
do $$
declare t text;
begin
  foreach t in array array['navigation_menus', 'navigation_items', 'hospital_seo'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function public.set_updated_at()', t);
  end loop;
  foreach t in array array['navigation_menus', 'navigation_items', 'hospital_seo', 'media_assets'] loop
    execute format('create trigger audit_row_change after insert or update or delete on public.%I
      for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- RLS aktif + akses dicabut, lalu dibuka minimum
alter table public.navigation_menus enable row level security;
alter table public.navigation_items enable row level security;
alter table public.hospital_seo enable row level security;
alter table public.media_assets enable row level security;
revoke all on table public.navigation_menus, public.navigation_items, public.hospital_seo,
  public.media_assets from anon, authenticated;

grant select on public.navigation_menus, public.navigation_items, public.hospital_seo
  to anon, authenticated;
grant select on public.media_assets to authenticated;
grant insert, delete on public.navigation_menus, public.navigation_items, public.hospital_seo,
  public.media_assets to authenticated;
-- id, hospital_id, created_at tidak boleh diubah klien (uploaded_by dan path media juga tetap)
grant update (name, is_active) on public.navigation_menus to authenticated;
grant update (menu_id, parent_id, label, link_type, url, open_in_new_tab, is_active, sort_order)
  on public.navigation_items to authenticated;
grant update (meta_title, meta_description, og_image_path, canonical_base_url, robots_index,
  robots_follow, sitemap_enabled) on public.hospital_seo to authenticated;
grant update (kind, alt_text, deleted_at) on public.media_assets to authenticated;

-- Policy baca publik
do $$
declare r record;
begin
  for r in
    select * from unnest(
      array['navigation_menus', 'navigation_items', 'hospital_seo'],
      array[
        'is_active',
        $c$is_active and exists (
            select 1 from public.navigation_menus m
            where m.id = navigation_items.menu_id and m.hospital_id = navigation_items.hospital_id
              and m.is_active)$c$,
        'true'
      ]
    ) as x(tbl, cond)
  loop
    execute format('create policy %I on public.%I for select to anon, authenticated
      using ((%s) and public.is_hospital_public(hospital_id))', r.tbl || '_select_public', r.tbl, r.cond);
  end loop;
end $$;

-- Policy anggota/superadmin dan tulis untuk semua tabel
do $$
declare t text;
begin
  foreach t in array array['navigation_menus', 'navigation_items', 'hospital_seo', 'media_assets'] loop
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_hospital_member(hospital_id))', t || '_select_member', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_superadmin())', t || '_select_superadmin', t);
    if t <> 'media_assets' then
      execute format('create policy %I on public.%I for insert to authenticated
        with check (public.is_superadmin() or public.is_hospital_admin(hospital_id))', t || '_insert', t);
    end if;
    execute format('create policy %I on public.%I for update to authenticated
      using (public.is_superadmin() or public.is_hospital_admin(hospital_id))
      with check (public.is_superadmin() or public.is_hospital_admin(hospital_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
      using (public.is_superadmin() or public.is_hospital_admin(hospital_id))', t || '_delete', t);
  end loop;
end $$;

-- media_assets: uploaded_by hanya boleh kosong atau milik pengunggah sendiri
create policy media_assets_insert on public.media_assets
  for insert to authenticated
  with check (
    (public.is_superadmin() or public.is_hospital_admin(hospital_id))
    and (uploaded_by is null or uploaded_by = (select auth.uid()))
  );

-- Retrofit: kolom path pada tabel lama wajib berada di folder tenant sendiri
do $$
declare r record;
begin
  for r in
    select * from unnest(
      array['hospital_profiles', 'hospital_profiles', 'hospital_profiles', 'doctors', 'nurses',
            'hospital_rooms', 'hospital_facilities', 'hospital_services'],
      array['logo_path', 'favicon_path', 'main_photo_path', 'photo_path', 'photo_path',
            'photo_path', 'photo_path', 'photo_path']
    ) as x(tbl, col)
  loop
    execute format(
      'alter table public.%1$I add constraint %1$s_%2$s_namespace check (
         %2$I is null
         or (char_length(%2$I) <= 500 and %2$I like hospital_id::text || ''/%%'' and %2$I not like ''%%..%%''))',
      r.tbl, r.col);
  end loop;
end $$;
