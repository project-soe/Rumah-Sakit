-- Migration: news_categories, news, gallery_albums, gallery_images, testimonials,
-- hospital_pages, homepage_sections
-- Baca publik: hanya konten published (dan sesuai aturan tiap tabel) pada tenant aktif.
-- Tulis: Hospital Admin tenant sendiri atau Superadmin.
-- Kolom *_path wajib berawalan '{hospital_id}/' dan tanpa '..' (namespace storage per tenant).

create table public.news_categories (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  name text not null check (char_length(name) between 2 and 100),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  unique (id, hospital_id)
);

create table public.news (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  category_id uuid,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 150),
  title text not null check (char_length(title) between 3 and 300),
  excerpt text check (char_length(excerpt) <= 500),
  content text check (char_length(content) <= 100000),
  thumbnail_path text check (
    thumbnail_path is null
    or (char_length(thumbnail_path) <= 500
        and thumbnail_path like hospital_id::text || '/%'
        and thumbnail_path not like '%..%')
  ),
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  author_name text check (char_length(author_name) <= 200),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  foreign key (category_id, hospital_id)
    references public.news_categories (id, hospital_id) on delete set null (category_id)
);
create index news_category_idx on public.news (hospital_id, category_id);
create index news_public_list_idx on public.news (hospital_id, published_at desc)
  where status = 'published' and deleted_at is null;

create table public.gallery_albums (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  title text not null check (char_length(title) between 2 and 200),
  description text check (char_length(description) <= 2000),
  cover_path text check (
    cover_path is null
    or (char_length(cover_path) <= 500
        and cover_path like hospital_id::text || '/%'
        and cover_path not like '%..%')
  ),
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug),
  unique (id, hospital_id)
);

create table public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  album_id uuid,
  image_path text not null check (
    char_length(image_path) <= 500
    and image_path like hospital_id::text || '/%'
    and image_path not like '%..%'
  ),
  alt_text text check (char_length(alt_text) <= 300),
  caption text check (char_length(caption) <= 500),
  category text check (char_length(category) <= 100),
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (album_id, hospital_id)
    references public.gallery_albums (id, hospital_id) on delete cascade
);
create index gallery_images_album_idx on public.gallery_images (hospital_id, album_id, sort_order);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 100),
  content text not null check (char_length(content) between 5 and 2000),
  rating smallint check (rating between 1 and 5),
  consent_given boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Testimoni tidak boleh dipublikasikan tanpa persetujuan
  check (status <> 'published' or consent_given)
);
create index testimonials_public_list_idx on public.testimonials (hospital_id, sort_order)
  where status = 'published' and consent_given and deleted_at is null;

create table public.hospital_pages (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  page_type text not null default 'custom'
    check (page_type in ('about', 'vision_mission', 'privacy_policy', 'custom')),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 100),
  title text not null check (char_length(title) between 2 and 200),
  content text check (char_length(content) <= 100000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hospital_id, slug)
);
-- Halaman bertipe baku hanya satu per tenant
create unique index hospital_pages_type_key on public.hospital_pages (hospital_id, page_type)
  where page_type <> 'custom' and deleted_at is null;

create table public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  section_type text not null check (section_type in (
    'hero', 'banner', 'featured_services', 'featured_doctors', 'facilities',
    'statistics', 'testimonials', 'news', 'footer'
  )),
  title text check (char_length(title) <= 200),
  subtitle text check (char_length(subtitle) <= 500),
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 20000),
  is_active boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index homepage_sections_public_idx on public.homepage_sections (hospital_id, sort_order)
  where is_active and status = 'published';

-- Triggers
do $$
declare t text;
begin
  foreach t in array array['news_categories','news','gallery_albums','gallery_images',
    'testimonials','hospital_pages','homepage_sections'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
create trigger set_published_at before insert or update on public.news
  for each row execute function public.set_published_at();
create trigger set_published_at before insert or update on public.hospital_pages
  for each row execute function public.set_published_at();

-- RLS aktif + akses dicabut, lalu dibuka minimum
alter table public.news_categories enable row level security;
alter table public.news enable row level security;
alter table public.gallery_albums enable row level security;
alter table public.gallery_images enable row level security;
alter table public.testimonials enable row level security;
alter table public.hospital_pages enable row level security;
alter table public.homepage_sections enable row level security;
revoke all on table public.news_categories, public.news, public.gallery_albums,
  public.gallery_images, public.testimonials, public.hospital_pages, public.homepage_sections
  from anon, authenticated;

grant select on public.news_categories, public.news, public.gallery_albums, public.gallery_images,
  public.testimonials, public.hospital_pages, public.homepage_sections to anon, authenticated;
grant insert, delete on public.news_categories, public.news, public.gallery_albums,
  public.gallery_images, public.testimonials, public.hospital_pages, public.homepage_sections
  to authenticated;
-- id, hospital_id, created_at (dan author_id di news) tidak boleh diubah klien
grant update (slug, name, is_active, sort_order) on public.news_categories to authenticated;
grant update (category_id, slug, title, excerpt, content, thumbnail_path, author_name, status,
  published_at, deleted_at) on public.news to authenticated;
grant update (slug, title, description, cover_path, status, sort_order, deleted_at)
  on public.gallery_albums to authenticated;
grant update (album_id, image_path, alt_text, caption, category, status, sort_order, deleted_at)
  on public.gallery_images to authenticated;
grant update (display_name, content, rating, consent_given, status, sort_order, deleted_at)
  on public.testimonials to authenticated;
grant update (page_type, slug, title, content, status, published_at, sort_order, deleted_at)
  on public.hospital_pages to authenticated;
grant update (section_type, title, subtitle, content, is_active, status, sort_order)
  on public.homepage_sections to authenticated;

-- Policy baca (kondisi publik berbeda per tabel)
do $$
declare r record;
begin
  for r in
    select * from unnest(
      array['news_categories', 'news', 'gallery_albums', 'gallery_images', 'testimonials',
            'hospital_pages', 'homepage_sections'],
      array[
        'is_active',
        $c$status = 'published' and deleted_at is null and published_at <= now()$c$,
        $c$status = 'published' and deleted_at is null$c$,
        $c$status = 'published' and deleted_at is null and (album_id is null or exists (
            select 1 from public.gallery_albums a
            where a.id = gallery_images.album_id and a.hospital_id = gallery_images.hospital_id
              and a.status = 'published' and a.deleted_at is null))$c$,
        $c$status = 'published' and consent_given and deleted_at is null$c$,
        $c$status = 'published' and deleted_at is null$c$,
        $c$is_active and status = 'published'$c$
      ]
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

-- Policy tulis seragam (insert untuk news dibuat terpisah di bawah)
do $$
declare t text;
begin
  foreach t in array array['news_categories','news','gallery_albums','gallery_images',
    'testimonials','hospital_pages','homepage_sections'] loop
    if t <> 'news' then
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

-- news: author_id hanya boleh kosong atau milik pembuat sendiri
create policy news_insert on public.news
  for insert to authenticated
  with check (
    (public.is_superadmin() or public.is_hospital_admin(hospital_id))
    and (author_id is null or author_id = (select auth.uid()))
  );
