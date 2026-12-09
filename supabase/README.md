# Supabase database

Project: Rumah-Sakit  
Supabase project ref: `ewpdrkfecodnizdpyzlx`

## Migration source and synchronization

The repository tracks 13 canonical SQL migrations in `supabase/migrations/`.

The SQL for the eleven historical migrations (the ten module migrations plus the security-hardening migration) was recovered from `supabase_migrations.schema_migrations.statements` in the live project and committed with the exact remote version/name pairs.

The uploaded local archive supplied the two foundational migrations:
- `20261208090000_core_tables.sql`
- `20261208091000_rls_core.sql`

The live schema already contained the objects from these two foundation migrations, but their version records were initially absent from remote history. They were registered as applied using `supabase migration repair`; their SQL was **not** re-executed against production.

## Current migration status

Verified on 2026-12-09 against Supabase project ref `ewpdrkfecodnizdpyzlx`:
- 13 migration versions are recorded in remote migration history.
- The two foundation versions and all eleven historical/module/security versions are present.
- The user also confirmed that the CLI local/remote migration list is fully synchronized.

To recheck from the repository root:

```bash
supabase link --project-ref ewpdrkfecodnizdpyzlx
supabase migration list --remote
```

Expected result: all 13 local versions match the 13 remote versions. If they do not match, stop and investigate. Do not run `supabase db push`, `supabase db reset`, or repair unrelated versions as a shortcut.

## Current schema inventory

The live `public` schema has 34 tables and RLS enabled on all 34. It has 180 policies, including 25 policies that include the `anon` role for public website content. Public policies must remain deliberately limited to published/public content.

Tables:
- `audit_logs`
- `departments`
- `doctor_credentials`
- `doctor_schedules`
- `doctors`
- `gallery_albums`
- `gallery_images`
- `homepage_sections`
- `hospital_contacts`
- `hospital_facilities`
- `hospital_members`
- `hospital_operating_hours`
- `hospital_pages`
- `hospital_profiles`
- `hospital_room_operations`
- `hospital_rooms`
- `hospital_seo`
- `hospital_services`
- `hospital_themes`
- `hospitals`
- `invitations`
- `media_assets`
- `navigation_items`
- `navigation_menus`
- `news`
- `news_categories`
- `nurses`
- `platform_settings`
- `profiles`
- `room_categories`
- `subscription_plans`
- `tenant_subscriptions`
- `testimonials`
- `user_roles`

Patient registration and electronic medical record tables are not present yet.

## Rules for future database changes

1. Every new database change must be committed as a timestamped SQL migration in `supabase/migrations/`.
2. Apply migrations to the intended Supabase project only after confirming its project ref.
3. Do not edit or delete already-applied migration history. Fix forward with a new migration.
4. Test RLS for anonymous, authenticated tenant member, hospital admin and superadmin contexts.
5. Keep service-role credentials out of frontend code and repository history.
6. Never use production patient data as test fixtures.
7. A passing RLS linter is not proof of tenant isolation; add explicit cross-tenant access tests.
8. Do not treat this project as production-ready for electronic medical records until legal, security, operational and interoperability requirements have been independently assessed.
