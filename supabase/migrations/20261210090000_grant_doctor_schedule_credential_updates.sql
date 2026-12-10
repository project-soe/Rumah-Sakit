-- Permit hospital admins to maintain schedules and private doctor credentials.
-- Existing RLS policies continue to enforce tenant ownership and admin authorization.
grant update (
  day_of_week, start_time, end_time, location, notes, is_active, updated_at
) on table public.doctor_schedules to authenticated;

grant update (
  str_number, updated_at
) on table public.doctor_credentials to authenticated;
