# Supabase database

Project: Rumah-Sakit  
Supabase project ref: `ewpdrkfecodnizdpyzlx`

## Important: source-of-truth and migration recovery

The live database contains the migration records listed below, but the original SQL source files for the first ten migrations were not present in the GitHub repository when this audit was performed. Supabase's migration history stores version/name metadata; it does not provide the original SQL text.

Do not invent historical migration files from names or mark reconstructed SQL as the original migrations. The live database is currently the source of truth for the existing schema. Before a fresh environment can be provisioned reproducibly, create and validate a schema baseline from a schema-only export (including tables, constraints, indexes, RLS policies, functions, triggers, grants, storage buckets and storage policies), then test it on a disposable database. Never apply a baseline over this already-provisioned project.

## Migration history observed

| Version | Name | Source in this repository |
|---|---|---|
| 20261208103525 | hospital_profile_contact_theme | Original SQL unavailable |
| 20261208103754 | staff_content | Original SQL unavailable |
| 20261208104253 | infrastructure_content | Original SQL unavailable |
| 20261208165243 | content_management | Original SQL unavailable |
| 20261208235104 | audit_logs | Original SQL unavailable |
| 20261208235209 | fix_audit_redaction_triggers | Original SQL unavailable |
| 20261209043119 | navigation_seo_media | Original SQL unavailable |
| 20261209044257 | invitations_subscriptions | Original SQL unavailable |
| 20261209044815 | storage_hospital_assets | Original SQL unavailable |
| 20261209045302 | index_doctor_credentials_hospital | Original SQL unavailable |
| 20261209091926 | revoke_public_execution_rls_auto_enable | `migrations/20261209091926_revoke_public_execution_rls_auto_enable.sql` |

The last migration is tracked here and was applied to the live project. It removes direct EXECUTE privileges on the RLS event-trigger function from application roles; the event trigger remains owned by the database owner.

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
