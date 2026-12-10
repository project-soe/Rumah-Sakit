# Security baseline and verification

## Current database baseline

The production Supabase project was checked on 2026-12-10:

- All 34 public base tables have Row Level Security enabled.
- No public views were present at the time of the check.
- SECURITY DEFINER functions in the public schema pin `search_path`.
- Anonymous SELECT is not granted on audit logs, doctor credentials, hospital memberships, room operations, invitations, tenant subscriptions, or user roles.
- `platform_settings` is intentionally readable to anonymous users only through its `settings_select_public` RLS policy (`is_public = true`).
- `is_hospital_public(uuid)` is the only SECURITY DEFINER function intentionally executable by `anon`; it returns only a boolean indicating whether a tenant is active and is used by public RLS policies.

These checks are a baseline, not proof of complete tenant isolation or regulatory compliance.

## Run the read-only database baseline

1. Open the Supabase Dashboard for project `ewpdrkfecodnizdpyzlx`.
2. Open SQL Editor.
3. Run the complete script at `supabase/tests/security_baseline.sql`.
4. A successful run ends with a NOTICE saying the security baseline passed. Any failed assertion raises an exception.

The script reads catalog metadata and privileges only. It does not modify application rows, policies, grants, or migrations.

## Security Advisor findings (2026-12-10)

The Supabase Security Advisor reported:

- SECURITY DEFINER functions executable by authenticated users. These are used by RLS policies and controlled RPCs. They have a pinned empty search_path; user-facing RPCs also validate `auth.uid()` and authorization in their function bodies. Do not blanket-revoke EXECUTE: doing so can break RLS policies. Review each function when its behavior changes.
- `is_hospital_public(uuid)` executable by anon. This is intentional for public tenant visibility checks and returns only a boolean.
- Leaked password protection is disabled. Enable it in Supabase Auth password/security settings before production use.

Security Advisor warnings must be reviewed individually; do not treat every SECURITY DEFINER warning as a vulnerability or suppress it without understanding its call sites.

## Required ongoing checks

- Test anonymous, hospital-admin, superadmin, and cross-tenant behavior after changes to policies or database functions.
- Keep service-role/secret keys out of frontend bundles and repository history.
- Use synthetic fixtures only.
- Run `pnpm lint`, `pnpm typecheck`, and `pnpm build` for each pull request.
- A green static build and a passing catalog baseline do not replace authenticated cross-tenant tests.
- Do not use production patient data for testing. Patient registration and medical-record modules require a separate security, legal, operational, and regulatory review.
