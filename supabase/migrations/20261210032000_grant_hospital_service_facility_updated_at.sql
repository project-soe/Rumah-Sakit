-- Allow Hospital Admin content editors to insert and update their own CMS records.
-- Existing RLS policies continue to enforce tenant ownership and role checks.
grant update (
  slug, name, description, icon, photo_path, schedule_info,
  additional_info, status, published_at, sort_order, deleted_at, updated_at
) on table public.hospital_services to authenticated;

grant update (
  slug, name, description, category, location, photo_path,
  status, published_at, sort_order, deleted_at, updated_at
) on table public.hospital_facilities to authenticated;
