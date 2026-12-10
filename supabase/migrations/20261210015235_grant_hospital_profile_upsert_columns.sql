-- Allow the Hospital Admin profile editor to upsert its tenant profile.
-- Keep UPDATE restricted to the conflict key and timestamp columns that were
-- missing from the existing column-level grants. RLS remains authoritative.
grant update (hospital_id, updated_at)
on table public.hospital_profiles
to authenticated;
