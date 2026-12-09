# Live Supabase inventory — Rumah-Sakit

Captured from project ref `ewpdrkfecodnizdpyzlx` on 2026-12-09.

- Public base tables: 34
- Tables with RLS enabled: 34
- RLS policies: 180
- Policies including role `anon`: 25
- Public functions observed: 22
- Patient registration / EHR tables: none detected

This is an inventory, not a restorable schema dump. It intentionally does not fabricate DDL or replace missing historical migration sources.

## Public functions observed

- accept_invitation
- audit_logs_block_changes
- audit_row_change
- create_default_subscription
- create_invitation
- effective_plan
- enforce_plan_features
- enforce_plan_limits
- handle_new_user
- is_admin_of_user
- is_hospital_admin
- is_hospital_member
- is_hospital_public
- is_superadmin
- navigation_items_check_depth
- rls_auto_enable
- set_published_at
- set_updated_at
- storage_path_hospital_id
- storage_usage_actual
- tenant_usage
- write_audit_log
