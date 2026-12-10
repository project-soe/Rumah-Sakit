-- Enable tenant admins to read their own theme and update website presentation settings.
-- RLS continues to enforce hospital membership/admin authorization.
drop policy if exists hospital_themes_select_member on public.hospital_themes;
drop policy if exists hospital_themes_select_admin on public.hospital_themes;
create policy hospital_themes_select_admin
on public.hospital_themes
for select
to authenticated
using (is_hospital_admin(hospital_id));

grant update (
  primary_color, secondary_color, accent_color, font_heading, font_body,
  border_radius, layout, color_mode, updated_at
) on table public.hospital_themes to authenticated;

grant update (
  title, subtitle, content, is_active, status, sort_order, updated_at
) on table public.homepage_sections to authenticated;

grant update (
  name, is_active, updated_at
) on table public.navigation_menus to authenticated;

grant update (
  parent_id, label, link_type, url, open_in_new_tab, is_active, sort_order, updated_at
) on table public.navigation_items to authenticated;

grant update (
  meta_title, meta_description, og_image_path, canonical_base_url,
  robots_index, robots_follow, sitemap_enabled, updated_at
) on table public.hospital_seo to authenticated;
