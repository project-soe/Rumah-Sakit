-- Allow Hospital Admins to update only their own hospital slug through a
-- narrowly scoped RPC. Direct UPDATE access to hospitals remains unchanged.

create or replace function public.update_hospital_slug(
  p_hospital_id uuid,
  p_slug text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_slug text := lower(btrim(coalesce(p_slug, '')));
  updated_slug text;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if not (
    public.is_superadmin()
    or public.is_hospital_admin(p_hospital_id)
  ) then
    raise exception 'Not authorized to update this hospital slug'
      using errcode = '42501';
  end if;

  if normalized_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or char_length(normalized_slug) not between 3 and 63
    or normalized_slug = any (array[
      'admin', 'superadmin', 'login', 'logout', 'auth', 'api', 'dashboard',
      'assets', 'static', 'public', 'app', 'www', 'docs', 'reset-password',
      'forgot-password', '404'
    ])
  then
    raise exception 'Invalid hospital slug'
      using errcode = '22023';
  end if;

  update public.hospitals
  set slug = normalized_slug
  where id = p_hospital_id
    and deleted_at is null
  returning slug into updated_slug;

  if updated_slug is null then
    raise exception 'Hospital not found'
      using errcode = 'P0002';
  end if;

  return updated_slug;
end;
$$;

revoke execute on function public.update_hospital_slug(uuid, text)
  from public, anon;
grant execute on function public.update_hospital_slug(uuid, text)
  to authenticated;
