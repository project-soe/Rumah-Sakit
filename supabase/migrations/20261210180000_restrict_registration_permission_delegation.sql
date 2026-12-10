-- Restrict delegated registration permissions to active hospital_staff members.
drop policy if exists hospital_member_permissions_insert_admin on public.hospital_member_permissions;
create policy hospital_member_permissions_insert_admin
  on public.hospital_member_permissions
  for insert to authenticated
  with check (
    public.is_hospital_admin(hospital_id)
    and granted_by = (select auth.uid())
    and user_id <> (select auth.uid())
    and permission_code not in ('clinical.records.read', 'clinical.records.write')
    and exists (
      select 1
      from public.hospital_members m
      join public.profiles p on p.id = m.user_id
      where m.hospital_id = hospital_member_permissions.hospital_id
        and m.user_id = hospital_member_permissions.user_id
        and m.role = 'hospital_staff'
        and m.is_active
        and p.is_active
    )
  );

drop policy if exists hospital_member_permissions_delete_admin on public.hospital_member_permissions;
create policy hospital_member_permissions_delete_admin
  on public.hospital_member_permissions
  for delete to authenticated
  using (
    public.is_hospital_admin(hospital_id)
    and permission_code not in ('clinical.records.read', 'clinical.records.write')
    and exists (
      select 1
      from public.hospital_members m
      where m.hospital_id = hospital_member_permissions.hospital_id
        and m.user_id = hospital_member_permissions.user_id
        and m.role = 'hospital_staff'
    )
  );
