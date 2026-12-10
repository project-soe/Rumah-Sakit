-- Allow tenant admins to upsert their own hospital contact record.
-- RLS policies still restrict rows to superadmins or the matching Hospital Admin.
grant update (hospital_id, updated_at)
on table public.hospital_contacts
to authenticated;
