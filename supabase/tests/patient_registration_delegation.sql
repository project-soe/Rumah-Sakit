-- Read-only assertions for delegated registration permission boundaries.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'hospital_member_permissions'
      and policyname = 'hospital_member_permissions_insert_admin'
      and with_check ilike '%m.role = ''hospital_staff''%'
  ) then
    raise exception 'permission grants must be restricted to hospital_staff';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'hospital_member_permissions'
      and policyname = 'hospital_member_permissions_delete_admin'
      and qual ilike '%m.role = ''hospital_staff''%'
  ) then
    raise exception 'permission revocation must be restricted to hospital_staff';
  end if;
end;
$$;
