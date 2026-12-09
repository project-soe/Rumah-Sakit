-- Keep the RLS auto-enable event trigger callable only by its owner.
-- Event triggers execute through PostgreSQL's DDL event system; application
-- roles do not need direct EXECUTE privileges on this function.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated, service_role;
