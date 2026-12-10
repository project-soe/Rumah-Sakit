-- Grant the column-level UPDATE privileges required by the Hospital Admin CMS.
-- Existing RLS policies remain the authorization boundary for each tenant row.
grant update (
  category_id, slug, title, excerpt, content, thumbnail_path,
  author_name, status, published_at, deleted_at, updated_at
) on table public.news to authenticated;

grant update (
  slug, name, is_active, sort_order, updated_at
) on table public.news_categories to authenticated;

grant update (
  slug, title, description, cover_path, status, sort_order,
  deleted_at, updated_at
) on table public.gallery_albums to authenticated;

grant update (
  album_id, image_path, alt_text, caption, category, status,
  sort_order, deleted_at, updated_at
) on table public.gallery_images to authenticated;
