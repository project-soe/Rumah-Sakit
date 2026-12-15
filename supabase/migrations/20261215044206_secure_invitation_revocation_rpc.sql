-- Secure, tenant-scoped invitation revocation.
-- Use a SECURITY DEFINER RPC so the operation has one auditable authorization
-- boundary and does not depend on the caller's table UPDATE policy behavior.
create or replace function public.revoke_invitation(
  p_invitation_id uuid,
  p_hospital_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_updated_id uuid;
begin
  if v_actor is null then
    raise exception 'tidak terautentikasi';
  end if;

  if not (
    public.is_superadmin()
    or public.is_hospital_admin(p_hospital_id)
  ) then
    raise exception 'tidak berwenang mencabut undangan';
  end if;

  update public.invitations
    set status = 'revoked'
    where id = p_invitation_id
      and hospital_id = p_hospital_id
      and status = 'pending'
    returning id into v_updated_id;

  return v_updated_id is not null;
end;
$$;

revoke execute on function public.revoke_invitation(uuid, uuid) from public, anon;
grant execute on function public.revoke_invitation(uuid, uuid) to authenticated;
