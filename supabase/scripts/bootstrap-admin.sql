-- ============================================================================
-- Study League: Secure Initial Admin Bootstrap
-- ============================================================================
-- INSTRUCTIONS:
-- 1. Register the first admin account normally via the application's /register page
--    (or create the user in Supabase Dashboard -> Authentication -> Users).
-- 2. Replace 'your-admin-email@example.com' below with that exact email address.
-- 3. Run this script in Supabase SQL Editor.
--
-- SECURITY:
-- - promote_initial_admin() only succeeds when ZERO admin accounts exist.
-- - It cannot be invoked from the browser (revoked from anon and authenticated).
-- ============================================================================

SELECT public.promote_initial_admin('dhruvarora595@example.com');
