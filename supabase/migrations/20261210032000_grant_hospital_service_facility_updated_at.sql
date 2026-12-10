-- Allow Hospital Admin content editors to update modification timestamps.
-- Tenant ownership remains enforced by the existing RLS UPDATE policies.
grant update (updated_at) on table public.hospital_services to authenticated;
grant update (updated_at) on table public.hospital_facilities to authenticated;
