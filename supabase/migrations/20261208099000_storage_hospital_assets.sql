-- Migration: bucket hospital-assets + policy Storage per tenant + penyelarasan media_assets.
-- Bucket publik khusus gambar. Path kanonik: {hospital_id}/{jenis}/{uuid}.{ext}
-- Catatan: unduhan lewat URL publik tidak melewati RLS; keamanan mengandalkan nama file acak
-- dan anon tidak dapat melihat daftar file. Dokumen (PDF/pasien) wajib bucket privat terpisah kelak.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hospital-assets', 'hospital-assets', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Mengembalikan hospital_id jika nama objek sesuai pola kanonik, selain itu null
create or replace function public.storage_path_hospital_id(p_name text)
returns uuid
language sql immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(logo|favicon|doctor|nurse|gallery|news|facility|service|room|seo)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|avif)$'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;
revoke execute on function public.storage_path_hospital_id(text) from public, anon;
grant execute on function public.storage_path_hospital_id(text) to authenticated;

-- Baca/daftar: anggota tenant pada foldernya, atau superadmin
create policy hospital_assets_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'hospital-assets'
    and (public.is_superadmin() or public.is_hospital_member(public.storage_path_hospital_id(name)))
  );

-- Unggah: admin tenant pada foldernya sendiri (atau superadmin), hanya path kanonik
create policy hospital_assets_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'hospital-assets'
    and public.storage_path_hospital_id(name) is not null
    and (public.is_superadmin() or public.is_hospital_admin(public.storage_path_hospital_id(name)))
  );

-- Hapus: admin tenant pada foldernya sendiri atau superadmin
create policy hospital_assets_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'hospital-assets'
    and (public.is_superadmin() or public.is_hospital_admin(public.storage_path_hospital_id(name)))
  );
-- Sengaja tanpa policy UPDATE: file tidak dapat ditimpa; penggantian = file baru.

-- Penyelarasan registri media_assets dengan bucket dan path kanonik
alter table public.media_assets drop constraint if exists media_assets_mime_type_check;
alter table public.media_assets drop constraint if exists media_assets_kind_check;
alter table public.media_assets
  add constraint media_assets_mime_images_only
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  add constraint media_assets_kind_folder
    check (kind in ('logo', 'favicon', 'doctor', 'nurse', 'gallery', 'news', 'facility', 'service', 'room', 'seo')),
  add constraint media_assets_path_canonical
    check (public.storage_path_hospital_id(path) = hospital_id and split_part(path, '/', 2) = kind);

-- Pemakaian storage aktual (dari Storage), untuk mendeteksi selisih dengan registri
create or replace function public.storage_usage_actual(p_hospital_id uuid)
returns bigint
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not (public.is_superadmin() or public.is_hospital_admin(p_hospital_id)) then
    raise exception 'tidak berwenang';
  end if;
  return (
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
    from storage.objects o
    where o.bucket_id = 'hospital-assets'
      and public.storage_path_hospital_id(o.name) = p_hospital_id
  );
end;
$$;
revoke execute on function public.storage_usage_actual(uuid) from public, anon;
grant execute on function public.storage_usage_actual(uuid) to authenticated;
