-- Reconcile the secure public registration intake schema.
-- The original migration shared version 20261210190000 with patient_master_foundation,
-- so Supabase could only record one of them. This idempotent migration restores a
-- unique, ordered migration-history entry and verifies the server-only boundaries.

create table if not exists public.registration_intake_rate_limits (
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  rate_key_hash text not null check (rate_key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  attempts integer not null default 1 check (attempts > 0),
  updated_at timestamptz not null default now(),
  primary key (hospital_id, rate_key_hash, window_start)
);

alter table public.registration_intake_rate_limits enable row level security;
revoke all on table public.registration_intake_rate_limits from public, anon, authenticated;
grant all on table public.registration_intake_rate_limits to service_role;

create or replace function public.consume_registration_rate_limit(
  p_hospital_id uuid,
  p_rate_key_hash text,
  p_window_seconds integer,
  p_max_attempts integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_window_start timestamptz;
  v_attempts integer;
begin
  if p_rate_key_hash !~ '^[0-9a-f]{64}$'
    or p_window_seconds < 60
    or p_window_seconds > 86400
    or p_max_attempts < 1
    or p_max_attempts > 100 then
    raise exception 'Invalid rate limit arguments';
  end if;

  if pg_catalog.random() < 0.01 then
    delete from public.registration_intake_rate_limits
    where window_start < now() - interval '48 hours';
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.registration_intake_rate_limits (
    hospital_id, rate_key_hash, window_start, attempts, updated_at
  )
  values (p_hospital_id, p_rate_key_hash, v_window_start, 1, now())
  on conflict (hospital_id, rate_key_hash, window_start)
  do update set
    attempts = public.registration_intake_rate_limits.attempts + 1,
    updated_at = now()
  returning attempts into v_attempts;

  return v_attempts <= p_max_attempts;
end;
$function$;

revoke all on function public.consume_registration_rate_limit(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_registration_rate_limit(uuid, text, integer, integer) to service_role;

create or replace function public.get_registration_turnstile_secret()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'rumah-sakit-registration-turnstile'
  order by created_at desc
  limit 1;
$function$;

revoke all on function public.get_registration_turnstile_secret() from public, anon, authenticated;
grant execute on function public.get_registration_turnstile_secret() to service_role;

grant select, insert on table public.patient_registrations to service_role;

comment on table public.registration_intake_rate_limits is
  'Rate limit buckets for public registration intake. Stores only keyed hashes, never raw IP addresses or phone numbers.';
comment on function public.get_registration_turnstile_secret() is
  'Server-only accessor for the Turnstile secret stored encrypted in Supabase Vault. Execute is restricted to service_role.';

do $verification$
begin
  if to_regclass('public.registration_intake_rate_limits') is null
     or to_regprocedure('public.consume_registration_rate_limit(uuid,text,integer,integer)') is null
     or to_regprocedure('public.get_registration_turnstile_secret()') is null then
    raise exception 'Registration intake security objects are incomplete';
  end if;

  if has_table_privilege('anon', 'public.registration_intake_rate_limits', 'SELECT')
     or has_table_privilege('authenticated', 'public.registration_intake_rate_limits', 'SELECT')
     or has_function_privilege('anon', 'public.consume_registration_rate_limit(uuid,text,integer,integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.consume_registration_rate_limit(uuid,text,integer,integer)', 'EXECUTE')
     or has_function_privilege('anon', 'public.get_registration_turnstile_secret()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.get_registration_turnstile_secret()', 'EXECUTE') then
    raise exception 'Registration intake security grants are too broad';
  end if;
end;
$verification$;
