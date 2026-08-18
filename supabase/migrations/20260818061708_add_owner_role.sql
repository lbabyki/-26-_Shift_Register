-- =========================================================
-- ACCOUNT HIERARCHY - ADD OWNER ROLE
-- OWNER > ADMIN > USER
-- =========================================================
-- Keep this enum change in its own migration so the new enum value is
-- committed before later migrations/functions use it.

alter type public.app_role
add value if not exists 'OWNER' before 'ADMIN';
