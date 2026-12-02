-- =====================================================================
-- PRODUCTION bootstrap: run once in the Supabase SQL editor after `db push`.
-- Creates the first super admin invitation. Then sign up in the admin
-- portal (or app) with this exact email.
-- =====================================================================
insert into invitations (school_id, email, role, full_name, expires_at)
values (null, 'YOUR-EMAIL@example.com', 'platform_admin', 'Your Name', now() + interval '2 days');
