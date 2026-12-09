# Supabase database

Project: Rumah-Sakit  
Supabase project ref: `ewpdrkfecodnizdpyzlx`

## Migration source and synchronization

The canonical SQL for the ten migrations recorded before the security-hardening migration was recovered directly from `supabase_migrations.schema_migrations.statements` in the live project. These files are committed using the exact remote version and name:

| Version | Name | Repository source |
|---|---|---|
| 20261208103525 | hospital_profile_contact_theme | `migrations/20261208103525_hospital_profile_contact_theme.sql` |
| 20261208103754 | staff_content | `migrations/20261208103754_staff_content.sql` |
| 20261208104253 | infrastructure_content | `migrations/20261208104253_infrastructure_content.sql` |
| 20261208165243 | content_management | `migrations/20261208165243_content_management.sql` |
| 20261208235104 | audit_logs | `migrations/20261208235104_audit_logs.sql` |
| 20261208235209 | fix_audit_redaction_triggers | `migrations/20261208235209_fix_audit_redaction_triggers.sql` |
| 20261209043119 | navigation_seo_media | `migrations/20261209043119_navigation_seo_media.sql` |
| 20261209044257 | invitations_subscriptions | `migrations/20261209044257_invitations_subscriptions.sql` |
| 20261209044815 | storage_hospital_assets | `migrations/20261209044815_storage_hospital_assets.sql` |
| 20261209045302 | index_doctor_credentials_hospital | `migrations/20261209045302_index_doctor_credentials_hospital.sql` |
| 20261209091926 | revoke_public_execution_rls_auto_enable | `migrations/20261209091926_revoke_public_execution_rls_auto_enable.sql` |

The uploaded local archive also contained the two foundational migrations `20261208090000_core_tables.sql` and `20261208091000_rls_core.sql`. The live database already contains the corresponding core tables, helper functions, grants and RLS policies, but these two versions were absent from the remote migration history. They are preserved in this repository and must be registered as already applied with `supabase migration repair`; **do not execute them against the existing live database**.

## Repair the two missing history entries

From the repository root, authenticate and link to the exact project, then inspect the migration list:

```bash
supabase login
supabase link --project-ref ewpdrkfecodnizdpyzlx
supabase migration list
```

After confirming the linked project ref is `ewpdrkfecodnizdpyzlx`, register only the two core migrations as applied. This changes migration history only; it does not execute their SQL:

```bash
supabase migration repair 20261208090000 20261208091000 --status applied
supabase migration list
```

Expected result: all 13 local versions match the 13 remote versions. If the list does not match exactly, stop. Do not run `supabase db push`, `supabase db reset`, or any repair against other versions until the mismatch is investigated.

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
