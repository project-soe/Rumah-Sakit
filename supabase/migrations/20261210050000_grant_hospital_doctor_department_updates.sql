-- Allow Hospital Admins to maintain public directory content.
-- Existing RLS policies continue to enforce hospital ownership and admin role.
grant update (
  slug, name, description, is_active, sort_order, updated_at
) on table public.departments to authenticated;

grant update (
  department_id, slug, full_name, academic_title, specialization,
  bio, education, experience, photo_path, is_active, sort_order,
  deleted_at, updated_at
) on table public.doctors to authenticated;
