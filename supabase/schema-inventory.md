# Live Supabase inventory — Rumah-Sakit

Captured from project ref `ewpdrkfecodnizdpyzlx` on 2026-12-09.

- Public base tables: 34
- Tables with RLS enabled: 34
- RLS policies: 180
- Policies including role `anon`: 25
- Public functions observed: 22
- Patient registration / EHR tables: none detected
- Remote migration records: 13
- Canonical migration files: 13
- Migration history: synchronized; both foundational versions are now recorded as applied

This inventory is not a restorable schema dump. The eleven historical SQL migration bodies were recovered from the live Supabase migration history and are tracked with their exact remote versions. The two foundational core migrations came from the uploaded local archive. Their schema objects were already present in the live database, so the missing version records were registered with `supabase migration repair` rather than re-executing their SQL.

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
